<?php

namespace App\Services;

use App\Models\AuditLog;
use App\Models\User;
use Illuminate\Database\Eloquent\Model;

/**
 * Writes the audit trail. Used for sensitive actions: an admin reading a child's position,
 * pairing / unpairing a device, publishing an alert, generating factory devices...
 */
class AuditService
{
    public function log(?User $actor, string $action, ?Model $subject = null, array $meta = []): void
    {
        AuditLog::create([
            'user_id'      => $actor?->id,
            'action'       => $action,
            'subject_type' => $subject ? class_basename($subject) : null,
            'subject_id'   => $subject ? (string) ($subject->getAttribute('public_id') ?? $subject->getKey()) : null,
            'meta'         => $meta ?: null,
            'ip'           => request()?->ip(),
        ]);
    }
}
