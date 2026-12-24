/** 数据统计页：有效学习时长、手机次数与时长、每日变化趋势 */
import { $, dayKey, fmtClock } from '../utils.js';
import { barChart, groupedBarChart, doughnutChart } from '../charts.js';
import { STATES, CLASS_LIST } from '../constants.js';
import { appState, dailyStats, focusRatio } from '../state.js';
import { fmtDuration } from '../phone_tracker.js';

function lastDays(n) {
  const out = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    out.push(dayKey(d.getTime()));
  }
  return out;
}

function studyMin(daily, key) {
  return (daily[key]?.studySec || 0) / 60;
}
function phoneMin(daily, key) {
  return (daily[key]?.phoneSec || 0) / 60;
}

function activeAvg(daily, days, fn) {
  const vals = days.map((k) => daily[k]).filter((d) => d && d.monitoredSec > 0).map(fn);
  return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
}

export function createStatsPage() {
  return {
    onShow() {
      const daily = appState.phone?.daily || {};
      const frameDaily = dailyStats();
      const today = dayKey(Date.now());
      const todayItem = daily[today] || { studySec: 0, phoneSec: 0, phoneCount: 0, events: [] };
      const todayRecords = appState.records.filter((r) => dayKey(r.startedAt) === today);
      const goal = Math.max(10, Number(appState.settings.goals?.studyMinutes) || 120);
      const study = todayItem.studySec / 60;

      /* 目标 */
      $('#goalText').textContent = `今日 ${study.toFixed(1)} 分钟 / 目标 ${goal} 分钟 · 摄像头有效时长`;
      $('#goalValue').textContent = `${Math.round(study)} 分`;
      $('#goalBar').style.width = Math.min(100, (study / goal) * 100).toFixed(1) + '%';

      /* 核心指标 */
      $('#sStudy').textContent = study.toFixed(1) + ' 分';
      $('#sPhoneCount').textContent = todayItem.phoneCount + ' 次';
      $('#sPhoneTime').textContent = fmtDuration(todayItem.phoneSec);

      const days = lastDays(7);
      const weekAvg = activeAvg(daily, days, (d) => d.studySec / 60);
      $('#sWeek').textContent = weekAvg === null ? '--' : Math.round(weekAvg) + ' 分';

      /* 连续达标天数 */
      let goalDays = 0;
      for (let i = 0; i < 90; i++) {
        const k = dayKey(Date.now() - i * 86400000);
        const item = daily[k];
        if (!item || !item.monitoredSec) continue;
        if (item.studySec / 60 >= goal) goalDays++;
        else if (i > 0) break;
      }
      $('#sDays').textContent = goalDays + ' 天';

      /* 图表 1：近 7 天有效学习时长 */
      barChart($('#studyChart'), {
        labels: days.map((k) => k.slice(5)),
        values: days.map((k) => Math.round(studyMin(daily, k))),
        colors: days.map((k) => (studyMin(daily, k) >= goal ? '#0E7C5A' : '#4E8A7A')),
        targetLine: goal
      });

      /* 图表 2：近 7 天手机时长 */
      barChart($('#phoneChart'), {
        labels: days.map((k) => k.slice(5)),
        values: days.map((k) => Math.round(phoneMin(daily, k))),
        colors: days.map(() => '#D92D20')
      });

      /* 图表 3：今日各时段 学习 vs 手机（分钟） */
      const buckets = [0, 3, 6, 9, 12, 15, 18, 21];
      const studyBuckets = new Array(8).fill(0);
      const phoneBuckets = new Array(8).fill(0);
      for (const ev of todayItem.events || []) {
        if (!ev.startedAt) continue;
        const h = new Date(ev.startedAt).getHours();
        const bi = Math.floor(h / 3);
        phoneBuckets[bi] += (ev.duration || 0) / 60;
      }
      (todayItem.studyByHour || []).forEach((sec, h) => {
        studyBuckets[Math.floor(h / 3)] += sec / 60;
      });
      groupedBarChart($('#hourChart'), {
        labels: buckets.map((h) => String(h).padStart(2, '0')),
        series: [
          { name: '学习', values: studyBuckets.map((v) => Number(v.toFixed(1))), color: '#0E7C5A' },
          { name: '手机', values: phoneBuckets.map((v) => Number(v.toFixed(1))), color: '#D92D20' }
        ]
      });

      /* 图表 4：离开与手机分布 */
      const types = CLASS_LIST.filter((c) => c !== 'normal');
      const typeCounts = types.map((c) => todayRecords.filter((r) => r.state === c).length);
      doughnutChart($('#typeChart'), {
        labels: types.map((c) => STATES[c].label),
        values: typeCounts,
        colors: types.map((c) => STATES[c].color)
      });

      /* 周小结 */
      const lines = [];
      if (weekAvg === null) {
        lines.push('近 7 天还没有监测数据，开始一次监测就能看到学习趋势。');
      } else {
        const prevAvg = activeAvg(daily, lastDays(14).slice(0, 7), (d) => d.studySec / 60);
        const diff = prevAvg === null ? '' : (() => {
          const d = Math.round(weekAvg - prevAvg);
          if (d === 0) return '，与上一周持平';
          return d > 0 ? `，比上一周多 ${d} 分钟` : `，比上一周少 ${Math.abs(d)} 分钟`;
        })();
        lines.push(`近 7 天日均有效学习 ${Math.round(weekAvg)} 分钟${diff}。`);
        const phoneAvg = activeAvg(daily, days, (d) => d.phoneSec / 60);
        const phoneCountAvg = activeAvg(daily, days, (d) => d.phoneCount);
        if (phoneAvg !== null) {
          lines.push(`日均看手机 ${phoneAvg.toFixed(1)} 分钟（约 ${Math.round(phoneCountAvg || 0)} 次）。`);
        }
        const weekRecords = appState.records.filter((r) => r.startedAt >= Date.now() - 7 * 86400000);
        const counts = {};
        weekRecords.forEach((r) => { counts[r.state] = (counts[r.state] || 0) + 1; });
        const top = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
        if (top) lines.push(`最常见的问题是「${STATES[top[0]]?.label || top[0]}」，共 ${top[1]} 次。`);
        if (goalDays > 0) lines.push(`已连续 ${goalDays} 天达到 ${goal} 分钟目标。`);
      }
      $('#weekSummary').textContent = lines.join(' ');

      /* 今日手机明细 */
      const events = (todayItem.events || []).slice().reverse();
      $('#phoneLogSummary').textContent = `共 ${events.length} 次 · ${fmtDuration(todayItem.phoneSec)}`;
      $('#phoneLog').innerHTML = events.length
        ? events.map((ev) => `<div class="log-item">
            <span class="dot" style="background:${STATES.phone.color}"></span>
            <span>${fmtClock(ev.startedAt)} – ${ev.endedAt ? fmtClock(ev.endedAt) : '进行中'}</span>
            <span class="muted">持续 ${fmtDuration(ev.duration || 0)}</span>
          </div>`).join('')
        : '<div class="empty-mini">今天还没拿起手机</div>';
    }
  };
}
