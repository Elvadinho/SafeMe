<?php

namespace Modules\Children\Enums;

/** What the parent is warned about. */
enum TrackerAlertType: string
{
    case LeftZone = 'left_zone';     // the child went out of every safe zone
    case BackInZone = 'back_in_zone';
    case Sos = 'sos';                // the child pressed the SOS button
}
