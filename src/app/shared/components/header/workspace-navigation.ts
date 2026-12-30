import { NgTemplateOutlet } from '@angular/common';
import { Component, input, output } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { StudyIcon } from '../ui/study-icon';
import { libraryLinks, WorkspaceLink } from './workspace-links';

@Component({
  selector: 'app-workspace-navigation',
  imports: [NgTemplateOutlet, RouterLink, RouterLinkActive, StudyIcon],
  templateUrl: './workspace-navigation.html',
  styleUrl: './workspace-navigation.css',
})
export class WorkspaceNavigation {
  readonly links = input.required<WorkspaceLink[]>();
  readonly showLibrary = input(true);
  readonly course = input.required<string>();
  readonly navigate = output<void>();
  readonly library = libraryLinks;
}
