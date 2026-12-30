import { App } from './ui/app';

// The script is injected on every toolbar click. The first click starts it, later clicks switch views.
const scope = globalThis as typeof globalThis & { __web2chat?: App };
if (scope.__web2chat) scope.__web2chat.toggle();
else {
  scope.__web2chat = new App();
  scope.__web2chat.optimise();
}
