/* ============================================================
   LabConnect – Modèle Statistiques (Tableau de bord admin)
   ============================================================ */
'use strict';

const db = require('../config/database');
const { uMeta } = require('./UserModel');

async function stats(dateFrom, dateTo, today) {
  const one = async (sql, p) => Number((await db.query(sql, p))[0].c);
  const byStatus = async (s) => one('SELECT COUNT(*) AS c FROM rendez_vous WHERE statut = ?', [s]);
  const perDayRows = await db.query(
    "SELECT date_rdv AS d, COUNT(*) AS c FROM rendez_vous WHERE date_rdv BETWEEN ? AND ? AND statut NOT IN ('annulé', 'refusé') GROUP BY date_rdv",
    [dateFrom, dateTo]
  );
  const perLab = await db.query(
    'SELECT l.nom AS label, COUNT(*) AS cnt FROM rendez_vous r JOIN laboratoires l ON l.id_laboratoire = r.id_laboratoire GROUP BY l.id_laboratoire, l.nom ORDER BY cnt DESC LIMIT 8'
  );
  const perExam = await db.query(
    'SELECT nom AS label, COUNT(*) AS cnt FROM rendez_vous_analyses GROUP BY nom ORDER BY cnt DESC LIMIT 6'
  );
  const perCity = await db.query(
    'SELECT ville AS label, COUNT(*) AS cnt FROM laboratoires GROUP BY ville ORDER BY cnt DESC LIMIT 6'
  );
  const rev = await db.query(
    "SELECT COALESCE(SUM(i.prix), 0) AS c FROM rendez_vous_analyses i JOIN rendez_vous r ON r.id_rdv = i.id_rdv WHERE r.statut = 'confirmé'"
  );
  const totalAppts = await one('SELECT COUNT(*) AS c FROM rendez_vous');
  const cancelled = await byStatus('annulé');
  const refused = await byStatus('refusé');
  const m = uMeta();
  const patientsCount = m.hasIdRole
    ? await one("SELECT COUNT(*) AS c FROM utilisateurs u JOIN roles rl ON rl.id = u.id_role WHERE LOWER(rl.nom) = 'patient'")
    : await one("SELECT COUNT(*) AS c FROM utilisateurs WHERE role = 'patient'");
  return {
    totals: {
      patients: patientsCount,
      appointments: totalAppts,
      pending: await byStatus('en attente'),
      confirmed: await byStatus('confirmé'),
      refused,
      cancelled,
      cancellationRate: totalAppts > 0 ? Math.round((cancelled * 100) / totalAppts) : 0,
      labs: await one('SELECT COUNT(*) AS c FROM laboratoires'),
      analyses: await one('SELECT COUNT(*) AS c FROM analyses'),
      today: await one("SELECT COUNT(*) AS c FROM rendez_vous WHERE date_rdv = ? AND statut NOT IN ('annulé', 'refusé')", [today]),
      revenue: Math.round(Number(rev[0].c) * 100) / 100
    },
    perDayMap: Object.fromEntries(perDayRows.map((r) => [r.d, Number(r.c)])),
    perLab: perLab.map((r) => ({ label: r.label, count: Number(r.cnt) })),
    perExam: perExam.map((r) => ({ label: r.label, count: Number(r.cnt) })),
    perCity: perCity.map((r) => ({ label: r.label, count: Number(r.cnt) }))
  };
}

module.exports = { stats };
