<?php
require_once __DIR__ . '/../backend/controllers/ReclamationController.php';

$controller = new ReclamationController($pdo);
$stats = $controller->getStats();
?>
<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#4A1E56">
  <title>Statistiques des réclamations – LabConnect</title>
  <link href="https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700&display=swap" rel="stylesheet">
  <style>
    :root {
      --p: #4A1E56;
      --p2: #6b3a7a;
      --bg: #f4f1f6;
      --card: #ffffff;
      --txt: #2b2b2b;
      --mut: #666666;
      --line: #dcd4e2;
      --warn: #c87d00;
      --warn-bg: #fff4db;
      --info: #1f6feb;
      --info-bg: #e6f0ff;
      --ok: #2e8b57;
      --ok-bg: #e3f5eb;
    }
    * {
      box-sizing: border-box;
    }
    body {
      margin: 0;
      font-family: 'Poppins', system-ui, sans-serif;
      background: var(--bg);
      color: var(--txt);
    }
    .topbar {
      background: var(--p);
      color: #ffffff;
      padding: 16px 28px;
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    .brand {
      font-size: 20px;
      font-weight: 700;
      letter-spacing: 0.3px;
    }
    .brand span {
      font-weight: 400;
      opacity: 0.85;
    }
    .wrap {
      max-width: 920px;
      margin: 40px auto;
      padding: 0 20px;
    }
    .panel {
      background: var(--card);
      border-radius: 12px;
      padding: 32px;
      box-shadow: 0 10px 30px rgba(74, 30, 86, 0.08);
      border-top: 5px solid var(--p);
    }
    .panel-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      margin-bottom: 24px;
      flex-wrap: wrap;
    }
    h1 {
      margin: 0;
      font-size: 26px;
      color: var(--p);
    }
    h2 {
      margin: 28px 0 14px;
      font-size: 18px;
      color: var(--p);
    }
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 16px;
    }
    @media (max-width: 760px) {
      .kpi-grid {
        grid-template-columns: repeat(2, 1fr);
      }
    }
    @media (max-width: 460px) {
      .kpi-grid {
        grid-template-columns: 1fr;
      }
    }
    .kpi-card {
      border: 1px solid var(--line);
      border-radius: 10px;
      padding: 18px;
      background: #ffffff;
    }
    .kpi-label {
      font-size: 13px;
      font-weight: 500;
      color: var(--mut);
      margin-bottom: 8px;
    }
    .kpi-value {
      font-size: 28px;
      font-weight: 700;
      color: var(--p);
      line-height: 1.1;
    }
    .kpi-sub {
      margin-top: 6px;
      font-size: 12px;
      color: var(--mut);
    }
    .breakdown-list {
      display: flex;
      flex-direction: column;
      gap: 14px;
    }
    .bar-row {
      border: 1px solid var(--line);
      border-radius: 10px;
      padding: 16px 18px;
      background: #ffffff;
    }
    .bar-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin-bottom: 10px;
      font-size: 14px;
      font-weight: 600;
    }
    .badge {
      display: inline-block;
      padding: 4px 12px;
      border-radius: 20px;
      font-size: 12px;
      font-weight: 600;
    }
    .badge.attente {
      background: var(--warn-bg);
      color: var(--warn);
    }
    .badge.cours {
      background: var(--info-bg);
      color: var(--info);
    }
    .badge.resolue {
      background: var(--ok-bg);
      color: var(--ok);
    }
    .track {
      width: 100%;
      height: 10px;
      background: #efeaf3;
      border-radius: 999px;
      overflow: hidden;
    }
    .fill {
      height: 100%;
      border-radius: 999px;
    }
    .fill.attente {
      background: var(--warn);
    }
    .fill.cours {
      background: var(--info);
    }
    .fill.resolue {
      background: var(--ok);
    }
    .extra-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 16px;
    }
    @media (max-width: 600px) {
      .extra-grid {
        grid-template-columns: 1fr;
      }
    }
  </style>
</head>
<body>
  <header class="topbar">
    <div class="brand">Lab<span>Connect</span></div>
    <div>Module Réclamations</div>
  </header>

  <main class="wrap">
    <section class="panel">
      <div class="panel-head">
        <h1>Statistiques des réclamations</h1>
      </div>

      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label">Total réclamations</div>
          <div class="kpi-value"><?php echo (int) $stats['total']; ?></div>
          <div class="kpi-sub">100% du volume</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">En attente</div>
          <div class="kpi-value"><?php echo (int) $stats['en_attente']; ?></div>
          <div class="kpi-sub"><?php echo number_format((float) $stats['pct_attente'], 1); ?>%</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">En cours</div>
          <div class="kpi-value"><?php echo (int) $stats['en_cours']; ?></div>
          <div class="kpi-sub"><?php echo number_format((float) $stats['pct_cours'], 1); ?>%</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Résolue</div>
          <div class="kpi-value"><?php echo (int) $stats['resolue']; ?></div>
          <div class="kpi-sub"><?php echo number_format((float) $stats['pct_resolue'], 1); ?>%</div>
        </div>
      </div>

      <h2>Répartition par statut</h2>
      <div class="breakdown-list">
        <div class="bar-row">
          <div class="bar-head">
            <span class="badge attente">En attente</span>
            <span><?php echo (int) $stats['en_attente']; ?> (<?php echo number_format((float) $stats['pct_attente'], 1); ?>%)</span>
          </div>
          <div class="track">
            <div class="fill attente" style="width: <?php echo min(100, max(0, (float) $stats['pct_attente'])); ?>%;"></div>
          </div>
        </div>

        <div class="bar-row">
          <div class="bar-head">
            <span class="badge cours">En cours</span>
            <span><?php echo (int) $stats['en_cours']; ?> (<?php echo number_format((float) $stats['pct_cours'], 1); ?>%)</span>
          </div>
          <div class="track">
            <div class="fill cours" style="width: <?php echo min(100, max(0, (float) $stats['pct_cours'])); ?>%;"></div>
          </div>
        </div>

        <div class="bar-row">
          <div class="bar-head">
            <span class="badge resolue">Résolue</span>
            <span><?php echo (int) $stats['resolue']; ?> (<?php echo number_format((float) $stats['pct_resolue'], 1); ?>%)</span>
          </div>
          <div class="track">
            <div class="fill resolue" style="width: <?php echo min(100, max(0, (float) $stats['pct_resolue'])); ?>%;"></div>
          </div>
        </div>
      </div>

      <h2>Suivi des réponses</h2>
      <div class="extra-grid">
        <div class="kpi-card">
          <div class="kpi-label">Réclamations avec réponse</div>
          <div class="kpi-value"><?php echo (int) $stats['reclamations_repondues']; ?></div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Total réponses envoyées</div>
          <div class="kpi-value"><?php echo (int) $stats['total_reponses']; ?></div>
        </div>
      </div>
    </section>
  </main>
</body>
</html>