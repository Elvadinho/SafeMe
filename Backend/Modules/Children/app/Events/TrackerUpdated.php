<?php

namespace Modules\Children\Events;

use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;

/**
 * "This tracker has news" pushed to its owner over WebSockets (Laravel Reverb).
 *
 * SECURITY:
 *  - PRIVATE channel tracker.{public_id}: only the parent who owns the device can join it
 *    (checked in routes/channels.php with the same rule as the API).
 *  - The message carries NO position: the page then re-reads the data with its login token.
 *    Even a misconfigured channel would not leak where a child is.
 */
class TrackerUpdated implements ShouldBroadcastNow
{
    public function __construct(
        public string $trackerId,
        public bool $hasAlert,
    ) {}

    public function broadcastOn(): array
    {
        return [new PrivateChannel('tracker.' . $this->trackerId)];
    }

    public function broadcastAs(): string
    {
        return 'tracker.updated';
    }

    public function broadcastWith(): array
    {
        return ['tracker_id' => $this->trackerId, 'has_alert' => $this->hasAlert, 'at' => now()->toIso8601String()];
    }
}
