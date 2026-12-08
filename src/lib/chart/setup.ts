// Chart.js with only the pieces the site's log–log line charts use, so the bundle stays small.
import { Chart, LinearScale, LineController, LineElement, LogarithmicScale, PointElement } from 'chart.js';
import { FONT_FAMILY } from './theme.ts';

Chart.register(LineController, LineElement, PointElement, LogarithmicScale, LinearScale);
// Axis ticks in the site's face, at the 11 px of the chart's other labels: Plex's figures are wide enough that 12 px
// leaves the 16 year ticks under 3 px apart at the narrowest wide chart (chart-rules rule 2).
Chart.defaults.font.family = FONT_FAMILY;
Chart.defaults.font.size = 11;

export { Chart };
