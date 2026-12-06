// Chart.js with only the pieces the site's log–log line charts use, so the bundle stays small.
import { Chart, LinearScale, LineController, LineElement, LogarithmicScale, PointElement } from 'chart.js';

Chart.register(LineController, LineElement, PointElement, LogarithmicScale, LinearScale);

export { Chart };
