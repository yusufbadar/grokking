// The cobalt theme. `astryx experimental theme editor` wrote this file once and never changes it again.
// The checked settings live in cobalt.settings.json and the generated cobalt.settings.ts;
// change them with `astryx experimental theme editor set cobalt ...`. Add your own changes below: they win over the settings.
import {defineTheme} from '@astryxdesign/core/theme';
import {cobaltSettings} from './cobalt.settings';

export const cobaltTheme = defineTheme({
  extends: cobaltSettings,
  name: 'cobalt',
});
