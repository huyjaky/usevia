import {
  faBrush,
  faBug,
  faTerminal,
  faGear,
  faKeyboard,
  faList,
  faGaugeHigh,
  faStethoscope,
} from '@fortawesome/free-solid-svg-icons';
import {ConfigurePane} from '../components/panes/configure';
import {Debug} from '../components/panes/debug';
import {DesignTab} from '../components/panes/design';
import {DefinitionsTab} from '../components/panes/definitions';
import {TypingTab} from '../components/panes/typing';
import {Settings} from '../components/panes/settings';
import {Test} from '../components/panes/test';
import {ErrorsPaneConfig} from '../components/panes/errors';
import {HIDConsole} from '../components/panes/hid-console';

export default [
  {
    key: 'default',
    component: ConfigurePane,
    icon: faKeyboard,
    title: 'Configure',
    path: '/',
  },
  {
    key: 'test',
    component: Test,
    icon: faStethoscope,
    path: '/test',
    title: 'Key Tester',
  },
  {
    key: 'typing',
    component: TypingTab,
    icon: faGaugeHigh,
    path: '/typing',
    title: 'Typing Test',
  },
  {
    key: 'definitions',
    component: DefinitionsTab,
    icon: faList,
    path: '/library',
    title: 'Definitions',
  },
  // Reached by clicking a definition in the Definitions tab; not shown in the menu
  {
    key: 'design',
    component: DesignTab,
    icon: faBrush,
    path: '/design',
    title: 'Design',
  },
  {
    key: 'console',
    component: HIDConsole,
    icon: faTerminal,
    path: '/console',
    title: 'HID Console',
  },
  {
    key: 'settings',
    component: Settings,
    icon: faGear,
    path: '/settings',
    title: 'Settings',
  },
  {
    key: 'debug',
    icon: faBug,
    component: Debug,
    path: '/debug',
    title: 'Debug',
  },
  ErrorsPaneConfig,
];
