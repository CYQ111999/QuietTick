/** 打卡激励页：连续天数、每日任务、坚持日历、成就徽章 */
import { $, dayKey } from '../utils.js';
import { icon } from '../icons.js';
import { BADGES } from '../motivation.js';
import { appState } from '../state.js';

function calendarCells(n = 56) {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  // 让最后一格落在周六，倒数第二格为周五……从 8 周前的周一开始
  const end = new Date(today);
  end.setDate(end.getDate() + (6 - today.getDay() + 7) % 7);
  const start = new Date(end);
  start.setDate(start.getDate() - (n - 1));
  const out = [];
  for (let i = 0; i < n; i++) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    out.push({ key: dayKey(d.getTime()), day: d.getDate(), future: d > today });
  }
  return out;
}

function levelOf(min) {
  if (min <= 0) return 0;
  if (min < 30) return 1;
  if (min < 60) return 2;
  if (min < 120) return 3;
  return 4;
}

export function createMotivationPage() {
  return {
    onShow() {
      const snap = appState.motivation?.snapshot?.() || appState.motivation?.refresh?.();
      if (!snap) return;
      const t = snap.todayInfo;
      const checkIn = snap.cfg.checkInMinutes;

      $('#vStreak').textContent = snap.streak;
      $('#vStreakTitle').textContent = snap.streak > 0 ? `连续打卡 ${snap.streak} 天` : '连续打卡';
      $('#vCheer').textContent = snap.cheer;
      $('#vCheckStatus').textContent = t.checkedIn ? '今日已打卡 ✓' : '今日未打卡';
      $('#vCheckProgress').textContent = `${Math.min(Math.round(t.studyMin), checkIn)} / ${checkIn} 分`;
      $('#vCheckBar').style.width = Math.min(100, (t.studyMin / checkIn) * 100).toFixed(1) + '%';
      $('#vCheckHint').textContent = t.checkedIn
        ? `今日有效学习 ${t.studyMin.toFixed(1)} 分钟 · 手机 ${t.phoneCount} 次 · ${t.phoneMin.toFixed(1)} 分钟`
        : `再专注 ${snap.remainToCheckIn} 分钟完成今日打卡`;

      const totalMin = snap.totalStudyMinutes;
      const hours = Math.floor(totalMin / 60);
      const mins = totalMin % 60;
      $('#vCumulative').textContent = totalMin >= 60 ? (totalMin / 60).toFixed(1) : String(totalMin);
      $('#vCumulativeUnit').textContent = totalMin >= 60 ? '小时' : '分钟';
      $('#vCumulativeSub').textContent = `约 ${hours} 小时 ${mins} 分 · 今日 +${Math.round(t.studyMin)} 分`;
      const next = snap.nextMilestone || { name: '持续深耕', remain: 0, progress: 1 };
      $('#vCumulativeBar').style.width = Math.round((next.progress || 0) * 100) + '%';
      $('#vCumulativeNext').textContent = `距「${next.name}」还差 ${next.remain} 分钟`;

      const vault = appState.rewardVault?.state?.() || { level: 1, name: '启程者', totalXp: 0 };
      $('#vTotalStudy').textContent = `Lv.${vault.level} ${vault.name}`;
      $('#vTotalHours').textContent = `Lv.${vault.level}`;
      $('#vTotalXp').textContent = vault.totalXp;
      $('#vTotalDays').textContent = snap.totalCheckDays + ' 天';
      $('#vLongest').textContent = snap.longest;
      $('#vTotalPhone').textContent = snap.totalPhoneMin + ' 分';
      $('#vTotalPhoneCount').textContent = snap.totalPhoneCount;
      $('#vCleanDays').textContent = snap.cleanDays.length + ' 天';

      const done = t.missions.filter((m) => m.done).length;
      $('#vMissionCount').textContent = `${done} / ${t.missions.length} 完成`;
      $('#vMissions').innerHTML = t.missions.map((m) => `<div class="mission ${m.done ? 'done' : ''}">
        <span class="mission-mark">${icon(m.done ? 'check' : 'clock')}</span>
        <div class="mission-body">
          <div class="mission-head"><strong>${m.name}</strong><span class="muted">${m.value} / ${m.target} ${m.unit}</span></div>
          <div class="mission-desc">${m.desc}</div>
          <div class="mission-bar"><i style="width:${Math.round(m.progress * 100)}%"></i></div>
        </div>
      </div>`).join('');

      $('#vCalendar').innerHTML = calendarCells(56).map((c) => {
        const d = snap.dayInfo[c.key];
        const min = d?.studyMin || 0;
        const lv = levelOf(min);
        const cls = ['cal-cell', 'l' + lv, d?.checkedIn ? 'checked' : '', c.future ? 'future' : '', c.key === snap.today ? 'today' : ''].join(' ');
        const title = `${c.key} · 有效学习 ${min.toFixed(1)} 分钟${d?.checkedIn ? ' · 已打卡' : ''}`;
        return `<div class="${cls}" title="${title}"><span>${c.day}</span>${d?.checkedIn ? '<i>✓</i>' : ''}</div>`;
      }).join('');

      const unlockedCount = BADGES.filter((b) => snap.unlocked[b.id]).length;
      $('#vBadgeCount').textContent = `${unlockedCount} / ${BADGES.length} 解锁`;
      $('#vBadges').innerHTML = BADGES.map((b) => `<div class="badge ${snap.unlocked[b.id] ? 'unlocked' : ''}" style="--badge:${b.color}">
        <span class="badge-icon">${icon(b.icon)}</span>
        <div class="badge-copy"><strong>${b.name}</strong><small>${b.desc}</small></div>
        <span class="badge-state">${snap.unlocked[b.id] ? '已解锁' : '未解锁'}</span>
      </div>`).join('');
    }
  };
}
