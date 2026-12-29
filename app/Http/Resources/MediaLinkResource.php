<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class MediaLinkResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'token' => $this->token,
            'expires_at' => $this->expires_at?->toIso8601String(),
            'is_expired' => $this->expires_at && now()->greaterThan($this->expires_at),
            'media' => $this->whenLoaded('media', fn () => new MediaResource($this->media)),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
