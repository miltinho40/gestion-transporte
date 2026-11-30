import { Component } from '@angular/core';
import { LucideCornerDownLeft } from '@lucide/angular';

@Component({
  selector: 'app-trip-return-badge',
  imports: [LucideCornerDownLeft],
  template: `<span class="reports-return-badge"><svg lucideCornerDownLeft size="12"></svg> Retorno</span>`
})
export class TripReturnBadgeComponent {}
