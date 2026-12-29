<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreMediaLinkRequest;
use App\Http\Resources\MediaLinkResource;
use App\Http\Resources\MediaResource;
use App\Models\MediaLink;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Str;

class MediaLinkController extends Controller
{
    // Daftar tautan milik pengguna yang sedang login (termasuk yang sudah kedaluwarsa).
    public function index(): AnonymousResourceCollection
    {
        $links = MediaLink::query()
            ->with('media')
            ->where('user_id', auth('api')->id())
            ->orderByDesc('created_at')
            ->paginate(10);

        return MediaLinkResource::collection($links);
    }

    // Membuat tautan berbagi untuk sebuah media.
    public function store(StoreMediaLinkRequest $request): JsonResponse
    {
        $mediaId = (int) $request->validated('media_id');

        // Token acak minimal 20 karakter dibuat oleh backend, bukan ID berurutan.
        do {
            $token = Str::random(40);
        } while (MediaLink::query()->where('token', $token)->exists());

        // Masa berlaku 24 jam ditentukan oleh backend, bukan dikirim frontend.
        $link = MediaLink::query()->create([
            'user_id' => auth('api')->id(),
            'media_id' => $mediaId,
            'token' => $token,
            'expires_at' => now()->addDay(),
        ]);

        return (new MediaLinkResource($link->load('media')))
            ->additional(['message' => 'Tautan berhasil dibuat.'])
            ->response()
            ->setStatusCode(201);
    }

    // Membuka tautan (publik, tanpa login). Hanya mengembalikan data media.
    public function show(string $token): MediaResource|JsonResponse
    {
        $link = MediaLink::query()->with('media')->where('token', $token)->first();

        if (! $link) {
            return response()->json([
                'message' => 'Tautan tidak ditemukan atau sudah dicabut.',
            ], 404);
        }

        if ($link->expires_at && now()->greaterThan($link->expires_at)) {
            return response()->json([
                'message' => 'Tautan sudah kedaluwarsa.',
            ], 410);
        }

        // Respons hanya berisi data media (judul, jenis, cover), tanpa data pembuat.
        return new MediaResource($link->media);
    }

    // Mencabut tautan milik sendiri.
    public function destroy(MediaLink $mediaLink): JsonResponse
    {
        if ($mediaLink->user_id !== auth('api')->id()) {
            return response()->json([
                'message' => 'Anda hanya dapat mencabut tautan milik sendiri.',
            ], 403);
        }

        $mediaLink->delete();

        return response()->json([
            'message' => 'Tautan berhasil dicabut.',
        ], 200);
    }
}
