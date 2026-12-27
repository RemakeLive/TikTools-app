import { shallowReactive } from 'vue';
import { createProjects, type ProjectFrame } from './projects.ts';
import type { StyledAlert } from './settings.ts';

export interface MonitorState {
  installed: boolean;
  blocked: boolean;
  output?: ProjectFrame | StyledAlert;
}

export function createMonitor(display: (alert: StyledAlert) => void, project?: (frame: ProjectFrame) => void) {
  // Keep documents outside deep Vue proxies so the sandbox can clone them.
  const state = shallowReactive<MonitorState>({ installed: false, blocked: false });
  let target = '';
  const projects = createProjects(frame => {
    if (project) project(frame);
    else if (!target || target === frame.id) state.output = frame;
    if (frame.alert) display(frame.alert);
  });

  function currentAlert() {
    const output = state.output;
    return output && 'cue' in output ? output.alert : output;
  }

  return {
    state, projects, currentAlert,
    select(id: string) {
      target = id;
      state.output = undefined;
    },
    action(alert: StyledAlert, manual: boolean) {
      // A known project owns delivery, including the decision to stay silent.
      if (projects.action(alert, manual)) return;
      if (!project && (!target || alert.document === target)) state.output = alert;
      if (manual) display(alert);
    },
    replay() {
      if (!state.output) return;
      state.output = { ...state.output };
      const alert = currentAlert();
      if (alert) display(alert);
    },
  };
}
