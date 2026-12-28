import { createRouter, createWebHashHistory, type Router, type RouterHistory } from 'vue-router';
import { routes } from './routes.ts';

export function createAppRouter(history: RouterHistory = createWebHashHistory()): Router {
  return createRouter({
    history,
    routes,
  });
}
