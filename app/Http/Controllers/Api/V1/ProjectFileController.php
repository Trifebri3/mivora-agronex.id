<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Project;
use App\Models\ProjectFile;
use App\Services\AuditService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ProjectFileController extends Controller
{
    /**
     * Section 7.2: Strict Project & File Isolation per User.
     * User ONLY sees their own projects/files. Super Admin can view all or filter by owner_id.
     */
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $query = Project::with(['owner:id,name,email', 'files.uploader:id,name'])->orderByDesc('created_at');

        if (! $user->isSuperAdmin()) {
            $query->where('owner_id', $user->id);
        } elseif ($request->filled('owner_id')) {
            $query->where('owner_id', (int) $request->query('owner_id'));
        }

        return response()->json([
            'projects' => $query->get(),
            'storage_namespace' => sprintf('/projects/user-%03d/', $user->id),
        ]);
    }

    public function storeProject(Request $request): JsonResponse
    {
        $user = $request->user();
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'description' => ['nullable', 'string', 'max:500'],
        ]);

        $project = Project::create([
            'project_code' => sprintf('PRJ-U%03d-%s', $user->id, strtoupper(Str::random(4))),
            'owner_id' => $user->id,
            'name' => $validated['name'],
            'description' => $validated['description'] ?? null,
            'storage_prefix' => sprintf('projects/user-%03d', $user->id),
            'status' => 'active',
        ]);

        AuditService::log($user, 'project.created', 'project', $project->project_code, null, ['name' => $project->name], 'api', $request);

        return response()->json(['message' => 'Ruang proyek baru berhasil dibuat.', 'project' => $project->load('files')], 201);
    }

    public function uploadFile(Request $request, string $project_code): JsonResponse
    {
        $user = $request->user();
        $project = Project::where('project_code', $project_code)->firstOrFail();

        if (! $user->isSuperAdmin() && (int) $project->owner_id !== (int) $user->id) {
            abort(403, 'Akses ditolak. Anda tidak dapat mengunggah file ke proyek milik User lain.');
        }

        $validated = $request->validate([
            'file' => ['required', 'file', 'max:10240'], // max 10MB
            'category' => ['nullable', 'in:document,dataset,calibration,photo,report'],
            'notes' => ['nullable', 'string', 'max:500'],
        ]);

        $uploaded = $request->file('file');
        $safeBase = Str::slug(pathinfo($uploaded->getClientOriginalName(), PATHINFO_FILENAME)) ?: 'file';
        $ext = strtolower($uploaded->getClientOriginalExtension() ?: 'bin');
        $fileCode = 'FIL-' . now()->format('YmdHis') . '-' . strtoupper(Str::random(4));
        $storedName = "{$fileCode}-{$safeBase}.{$ext}";

        // Stored exclusively on private local disk under isolated user namespace
        $storedPath = $uploaded->storeAs($project->storage_prefix, $storedName, 'local');
        $sha = hash_file('sha256', $uploaded->getRealPath());

        $record = ProjectFile::create([
            'file_code' => $fileCode,
            'project_id' => $project->id,
            'owner_id' => $project->owner_id,
            'uploaded_by' => $user->id,
            'original_name' => $uploaded->getClientOriginalName(),
            'stored_path' => $storedPath,
            'mime_type' => $uploaded->getClientMimeType(),
            'size_bytes' => $uploaded->getSize(),
            'category' => $validated['category'] ?? 'document',
            'sha256' => $sha,
            'notes' => $validated['notes'] ?? null,
        ]);

        AuditService::log($user, 'project_file.uploaded', 'project_file', $record->file_code, null, [
            'project_code' => $project->project_code,
            'owner_id' => $project->owner_id,
            'original_name' => $record->original_name,
            'size_bytes' => $record->size_bytes,
        ], 'api', $request);

        return response()->json([
            'message' => 'File berhasil diunggah ke penyimpanan privat proyek Anda.',
            'file' => $record->load('uploader:id,name'),
        ], 201);
    }

    public function downloadFile(Request $request, string $file_code): StreamedResponse
    {
        $user = $request->user();
        $file = ProjectFile::where('file_code', $file_code)->firstOrFail();

        // Mandatory backend ownership check (Section 7.2 & 9)
        if (! $user->isSuperAdmin() && (int) $file->owner_id !== (int) $user->id) {
            abort(403, 'Akses ditolak. File ini milik proyek User lain.');
        }

        if (! Storage::disk('local')->exists($file->stored_path)) {
            abort(404, 'File tidak ditemukan pada penyimpanan privat.');
        }

        AuditService::log($user, 'project_file.downloaded', 'project_file', $file->file_code, null, [
            'original_name' => $file->original_name,
            'owner_id' => $file->owner_id,
        ], 'api', $request);

        return Storage::disk('local')->download($file->stored_path, $file->original_name);
    }

    public function deleteFile(Request $request, string $file_code): JsonResponse
    {
        $user = $request->user();
        $file = ProjectFile::where('file_code', $file_code)->firstOrFail();

        if (! $user->isSuperAdmin() && (int) $file->owner_id !== (int) $user->id) {
            abort(403, 'Akses ditolak. Anda tidak dapat menghapus file milik User lain.');
        }

        Storage::disk('local')->delete($file->stored_path);
        $meta = ['original_name' => $file->original_name, 'owner_id' => $file->owner_id];
        $file->delete();

        AuditService::log($user, 'project_file.deleted', 'project_file', $file_code, $meta, null, 'api', $request);

        return response()->json(['message' => 'File proyek berhasil dihapus.']);
    }
}

