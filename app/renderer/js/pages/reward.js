/** 结束监测后的「领取战报」弹层：数据、评级、累计专注跳动增长、专注能量与成就 */
import { $ } from '../utils.js';
import { icon } from '../icons.js';
import { fmtDuration } from '../phone_tracker.js';

function studyText(sec) {
  const min = Math.floor(Math.max(0, sec) / 60);
  if (min >= 60) return `${Math.floor(min / 60)} 时 ${min % 60} 分`;
  return `${min} 分`;
}

function totalFormatter(useHours) {
  return useHours
    ? (v) => (Math.max(0, v) / 60).toFixed(1)
    : (v) => String(Math.round(Math.max(0, v)));
}

function confetti(accent) {
  const box = $('#rewardConfetti');
  const colors = [accent, '#D97706', '#1F5FA8', '#7C3AED', '#0E7C5A'];
  box.innerHTML = Array.from({ length: 18 }, (_, i) => {
    const left = 6 + ((i * 53) % 88);
    const delay = (i % 6) * 0.11;
    const color = colors[i % colors.length];
    return `<i style="left:${left}%;background:${color};animation-delay:${delay}s"></i>`;
  }).join('');
}

/** 游戏战力式数字跳动增长：easeOutCubic + 跳动脉冲，支持减少动效偏好 */
function animateCount(el, from, to, { duration = 900, delay = 0, format = String } = {}) {
  if (!el) return;
  if (el._countRaf) cancelAnimationFrame(el._countRaf);
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  const a = Number(from) || 0;
  const b = Number(to) || 0;
  el.textContent = format(b);
  if (reduced || duration <= 0 || Math.abs(b - a) < 0.01) return;

  el.textContent = format(a);
  el.classList.add('counting');
  let start = 0;
  const step = (ts) => {
    if (!start) start = ts;
    const p = Math.min(1, (ts - start - delay) / duration);
    if (p < 0) { el._countRaf = requestAnimationFrame(step); return; }
    const eased = 1 - Math.pow(1 - Math.max(0, p), 3);
    el.textContent = format(a + (b - a) * eased);
    if (p < 1) {
      el._countRaf = requestAnimationFrame(step);
    } else {
      el._countRaf = null;
      el.classList.remove('counting');
      el.classList.remove('count-tick');
      void el.offsetWidth;
      el.classList.add('count-tick');
    }
  };
  el._countRaf = requestAnimationFrame(step);
}

export function createRewardOverlay({ vault, onGoMotivation = () => {} } = {}) {
  const backdrop = $('#rewardBackdrop');
  let lastReport = null;
  const animatedIds = ['rewardTotalAfter', 'rewardStudy', 'rewardQuality', 'rewardXp'];

  function cancelAnimations() {
    for (const id of animatedIds) {
      const el = $('#' + id);
      if (el?._countRaf) cancelAnimationFrame(el._countRaf);
      if (el?._countRaf) el._countRaf = null;
      el?.classList.remove('counting', 'count-tick');
    }
  }

  function close() {
    cancelAnimations();
    backdrop.hidden = true;
    $('#rewardConfetti').innerHTML = '';
  }

  function bind() {
    $('#rewardClaim').addEventListener('click', close);
    $('#rewardClose').addEventListener('click', close);
    $('#rewardGoMotivation').addEventListener('click', () => { close(); onGoMotivation(); });
    backdrop.addEventListener('click', (e) => { if (e.target === backdrop) close(); });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !backdrop.hidden) close();
    });
  }

  function show(report) {
    if (!report) return;
    cancelAnimations();
    lastReport = report;
    const claim = vault?.claim(report) || { level: 1, name: '启程者', cur: 0, need: 300, pct: 0, gained: report.xp, leveledUp: false, totalXp: report.xp };
    const accent = report.gradeInfo?.color || '#0E7C5A';
    backdrop.style.setProperty('--reward-accent', accent);

    $('#rewardKicker').textContent = `本段监测战报 · ${report.durationMin} 分钟`;
    $('#rewardGrade').textContent = report.grade;
    $('#rewardTitle').textContent = report.gradeInfo?.title || '专注完成';
    $('#rewardTag').textContent = report.gradeInfo?.tag || '';
    $('#rewardHeadline').textContent = report.headline;
    $('#rewardDetail').textContent = report.detail;
    $('#rewardPhone').textContent = `${report.phoneCount} 次 · ${fmtDuration(report.phoneSec)}`;
    $('#rewardLevel').textContent = `Lv.${claim.level} ${claim.name}`;
    $('#rewardXpFoot').textContent = `距 Lv.${claim.level + 1} 还差 ${Math.max(0, claim.need - claim.cur)} 能量 · 累计 ${claim.totalXp}`;
    $('#rewardChips').innerHTML = (report.chips || []).map((c) => `<span class="reward-chip">${c}</span>`).join('');
    $('#rewardNext').textContent = report.next;

    // 累计总专注：像游戏战力一样从旧值跳动增长到新值
    const gain = Math.max(0, Math.round(report.totalGainMin ?? report.studySec / 60));
    const after = report.totalStudyAfter != null ? Math.max(0, report.totalStudyAfter) : null;
    const before = report.totalStudyBefore != null ? Math.max(0, report.totalStudyBefore) : (after != null ? Math.max(0, after - gain) : 0);
    const useHours = (after ?? before) >= 60;
    const fmtTotal = totalFormatter(useHours);
    $('#rewardTotalBefore').textContent = fmtTotal(before);
    $('#rewardTotalUnit').textContent = useHours ? '小时' : '分钟';
    $('#rewardPowerGain').textContent = `+${gain} 分`;
    $('#rewardPowerGain').classList.remove('gain-pop');
    void $('#rewardPowerGain').offsetWidth;
    $('#rewardPowerGain').classList.add('gain-pop');
    const next = report.motivation?.nextMilestone;
    $('#rewardPowerFoot').textContent = next
      ? `本段 +${gain} 分 · 距「${next.name}」还差 ${next.remain} 分钟`
      : `本段 +${gain} 分 · 每一刻都算数`;
    animateCount($('#rewardTotalAfter'), before, after ?? before + gain, { duration: 1250, delay: 120, format: fmtTotal });
    animateCount($('#rewardStudy'), 0, Math.round(report.studySec / 60), { duration: 780, delay: 80, format: (v) => `${Math.round(v)} 分` });
    animateCount($('#rewardQuality'), 0, Math.round(report.quality * 100), { duration: 820, delay: 140, format: (v) => `${Math.round(v)}%` });
    animateCount($('#rewardXp'), 0, claim.gained, { duration: 1050, delay: 240, format: (v) => `+${Math.round(v)} 专注能量` });

    const levelUp = $('#rewardLevelUp');
    levelUp.hidden = !claim.leveledUp;
    levelUp.textContent = claim.leveledUp ? `★ 段位提升 · Lv.${claim.level} ${claim.name}` : '';

    const badges = report.recentBadges || [];
    $('#rewardBadges').hidden = badges.length === 0;
    $('#rewardBadgeRow').innerHTML = badges.map((b) =>
      `<span class="reward-badge-item">${icon(b.icon || 'award')}<span>${b.name}</span></span>`).join('');

    backdrop.hidden = false;
    confetti(accent);
    const bar = $('#rewardXpBar');
    bar.style.width = '0%';
    requestAnimationFrame(() => requestAnimationFrame(() => { bar.style.width = Math.round(claim.pct * 100) + '%'; }));
  }

  return { bind, show, close, get lastReport() { return lastReport; } };
}
