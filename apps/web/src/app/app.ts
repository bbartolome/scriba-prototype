import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { AppFrame } from './shell/app-frame';
import { DeviceClassService } from './shell/device-class';
import { NoticeBanners } from './shell/notice-banners';
import { ProjectSwitchFollow } from './shell/project-switch-follow';
import { ThemeService } from './shell/theme';

@Component({
  imports: [RouterOutlet, AppFrame, NoticeBanners],
  selector: 'app-root',
  styleUrl: './app.css',
  templateUrl: './app.html',
})
export class App {
  // Starts the theme service, so the stored choice applies before the first render.
  private readonly theme = inject(ThemeService);
  // Starts the device-class service at load: it posts the notice for a view that needs a larger screen.
  private readonly devices = inject(DeviceClassService);
  // Starts the follower of project-switched events, so project tabs move with the server.
  private readonly projectSwitch = inject(ProjectSwitchFollow);
}
