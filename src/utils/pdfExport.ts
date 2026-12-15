import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { BusinessSettings, Member, Purchase } from '../types/business';
import { computePayoutPreview, getBvTargetLabel } from './treeLogic';

function formatNumber(n: number): string {
  return n.toLocaleString('en-IN', { maximumFractionDigits: 2 });
}

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString('en-IN', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return iso;
  }
}

export function exportMembersDirectoryPdf(
  members: Member[],
  filterSummary: string,
  settings: BusinessSettings,
  includePayouts = true,
  appName = settings.appName || 'Heebaws'
): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  const nowStr = new Date().toLocaleString('en-IN');

  doc.setFontSize(16);
  doc.setTextColor(15, 23, 42);
  doc.text(`${appName} — Team Directory Report`, 40, 42);

  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  doc.text(`Filter: ${filterSummary} · Total Members: ${members.length} · Generated: ${nowStr}`, 40, 60);

  const memberMap = new Map(members.map((m) => [m.id, m]));
  const headers = [
    'Member ID',
    'Full Name',
    'Mobile',
    'Place',
    'Team Name',
    'Upline',
    'Branch',
    'Rank',
    'Personal BV',
    'B1 Total BV',
    'B2 Total BV',
    ...(includePayouts ? ['Est. Payout'] : []),
  ];

  autoTable(doc, {
    startY: 78,
    head: [headers],
    body: members.map((m) => {
      const upline = m.uplineId ? memberMap.get(m.uplineId)?.memberCode ?? m.uplineId : 'Root';
      const payout = computePayoutPreview(m.branch1ActiveBv, m.branch2ActiveBv, settings.payoutRate);
      return [
        m.memberCode,
        m.name,
        m.mobile,
        m.place || '—',
        m.teamName,
        upline,
        `B${m.uplineBranch}`,
        m.rankName,
        formatNumber(m.personalBv),
        formatNumber(m.branch1TotalBv),
        formatNumber(m.branch2TotalBv),
        ...(includePayouts ? [`${settings.currencySymbol}${formatNumber(payout.payoutAmount)}`] : []),
      ];
    }),
    styles: { fontSize: 8, cellPadding: 5, textColor: [15, 23, 42] },
    headStyles: { fillColor: [15, 118, 110], textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
  });

  doc.save(`bv-members-report-${Date.now()}.pdf`);
}

export function exportMemberProfilePdf(
  member: Member,
  allMembers: Member[],
  memberPurchases: Purchase[],
  downline: Member[],
  settings: BusinessSettings,
  includePayouts = true,
  appName = settings.appName || 'Heebaws'
): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const upline = member.uplineId
    ? allMembers.find((m) => m.id === member.uplineId)
    : null;
  const payout = computePayoutPreview(
    member.branch1ActiveBv,
    member.branch2ActiveBv,
    settings.payoutRate
  );

  doc.setFontSize(17);
  doc.setTextColor(15, 23, 42);
  doc.text(`${appName} — Member Profile: ${member.name}`, 40, 44);

  doc.setFontSize(10);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `ID: ${member.memberCode} · Mobile: ${member.mobile}${member.place ? ` · Place: ${member.place}` : ''} · Team: ${member.teamName} · Rank: ${member.rankName}`,
    40,
    62
  );
  doc.text(
    `Upline: ${upline ? `${upline.name} (${upline.memberCode}) on Branch ${member.uplineBranch}` : 'Top Root ID'}`,
    40,
    78
  );

  const metricRows = [
    [
      'Cumulative Total BV',
      `${formatNumber(member.branch1TotalBv)} BV`,
      `${formatNumber(member.branch2TotalBv)} BV`,
      `Personal: ${formatNumber(member.personalBv)} BV`,
    ],
    [
      'Active Volume',
      `${formatNumber(member.branch1ActiveBv)} BV`,
      `${formatNumber(member.branch2ActiveBv)} BV`,
      `Matched: ${formatNumber(payout.matchedBv)} BV`,
    ],
    ...(includePayouts
      ? [
          [
            'Next Cycle Carry-Forward',
            `${formatNumber(payout.carryForwardBranch1)} BV`,
            `${formatNumber(payout.carryForwardBranch2)} BV`,
            `Est. 12.5% Payout: ${settings.currencySymbol}${formatNumber(payout.payoutAmount)}`,
          ],
        ]
      : []),
  ];

  autoTable(doc, {
    startY: 96,
    head: [['Metric', 'Branch 1', 'Branch 2', 'Summary']],
    body: metricRows,
    styles: { fontSize: 9, cellPadding: 6 },
    headStyles: { fillColor: [15, 23, 42], textColor: 255 },
  });

  const afterMetricsY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 20;

  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text(`BV Entries (${memberPurchases.length})`, 40, afterMetricsY);

  autoTable(doc, {
    startY: afterMetricsY + 8,
    head: [['Date', 'Credited To', 'Note', 'BV Added', 'Status']],
    body:
      memberPurchases.length > 0
        ? memberPurchases.map((p) => [
            formatDate(p.createdAt),
            getBvTargetLabel(p.creditTarget),
            p.notes || '—',
            `${formatNumber(p.totalBv)} BV`,
            p.status,
          ])
        : [['—', 'No BV entries recorded yet', '—', '—', '—']],
    styles: { fontSize: 8.5, cellPadding: 5 },
    headStyles: { fillColor: [15, 118, 110], textColor: 255 },
  });

  const afterPurchasesY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 20;

  doc.setFontSize(12);
  doc.text(`Downline Team (${downline.length})`, 40, afterPurchasesY);

  autoTable(doc, {
    startY: afterPurchasesY + 8,
    head: [['ID', 'Name', 'Mobile', 'Branch', 'Rank', 'Personal BV']],
    body:
      downline.length > 0
        ? downline.slice(0, 60).map((d) => [
            d.memberCode,
            d.name,
            d.mobile,
            `Branch ${d.uplineBranch}`,
            d.rankName,
            `${formatNumber(d.personalBv)} BV`,
          ])
        : [['—', 'No downline members yet', '—', '—', '—', '—']],
    styles: { fontSize: 8.5, cellPadding: 5 },
    headStyles: { fillColor: [51, 65, 85], textColor: 255 },
  });

  doc.save(`bv-profile-${member.memberCode}.pdf`);
}

export function exportPurchasesReportPdf(
  purchases: Purchase[],
  periodLabel: string,
  settings: BusinessSettings,
  appName = settings.appName || 'Heebaws'
): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const confirmed = purchases.filter((p) => p.status === 'confirmed');
  const totalBv = confirmed.reduce((s, p) => s + p.totalBv, 0);

  doc.setFontSize(16);
  doc.setTextColor(15, 23, 42);
  doc.text(`${appName} — BV Ledger Report`, 40, 42);

  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Scope: ${periodLabel} · Confirmed Entries: ${confirmed.length} · Total BV: ${formatNumber(totalBv)}`,
    40,
    60
  );

  autoTable(doc, {
    startY: 78,
    head: [['Date', 'Member ID', 'Member Name', 'Credited To', 'BV Added', 'Note', 'Status']],
    body: purchases.map((p) => [
      formatDate(p.createdAt),
      p.memberCode,
      p.memberName,
      getBvTargetLabel(p.creditTarget),
      formatNumber(p.totalBv),
      p.notes || '—',
      p.status,
    ]),
    styles: { fontSize: 8, cellPadding: 5 },
    headStyles: { fillColor: [15, 118, 110], textColor: 255 },
    alternateRowStyles: { fillColor: [248, 250, 252] },
  });

  doc.save(`bv-ledger-report-${Date.now()}.pdf`);
}
