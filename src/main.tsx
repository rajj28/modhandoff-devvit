import { Devvit } from '@devvit/public-api';
import { registerModHandoffMenus } from './modhandoff/menu.js';
import { registerModHandoffScheduler } from './modhandoff/scheduler.js';
import { registerModHandoffTriggers } from './modhandoff/triggers.js';

// Enable all required Devvit capabilities
Devvit.configure({
  redditAPI: true,
  redis: true,
});

// Register all components
registerModHandoffTriggers();
registerModHandoffScheduler();
registerModHandoffMenus();

export default Devvit;
