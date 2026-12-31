// Roda uma vez, quando o volume é criado. dbAdmin permite à API criar coleções, índices e validadores.
db.getSiblingDB('team_dashboard').createUser({
  user: 'team', pwd: 'team-demo-only',
  roles: [{ role: 'readWrite', db: 'team_dashboard' }, { role: 'dbAdmin', db: 'team_dashboard' }],
});
