// Solo canali pubblici pensati per essere letti da altri programmi (RSS e feed ufficiali di YouTube).
const r = (id, nome, url, sito, categoria = 'testata', extra = {}) => ({ id, nome, tipo: 'rss', url, sito, categoria, ...extra });
const y = (id, nome, canale, categoria, extra = {}) => ({ id, nome, tipo: 'youtube', url: `https://www.youtube.com/feeds/videos.xml?channel_id=${canale}`, sito: `https://www.youtube.com/channel/${canale}`, categoria, minuti: 30, ...extra });
const club = (team_id, nome, url, sito) => r('club-' + team_id, `${nome} (sito ufficiale)`, url, sito, 'club', { team_id });
const yclub = (team_id, nome, canale, lingua = 'it') => y('yt-' + team_id, `${nome} (canale ufficiale)`, canale, 'club', { team_id, lingua, minuti: 60 });
export const FONTI = [
  y('romano', 'Fabrizio Romano', 'UCX1em-uaFMS02Rrk_Bowyng', 'giornalista', { lingua: 'en', minuti: 10 }),
  r('dimarzio', 'Gianluca Di Marzio', 'https://www.gianlucadimarzio.com/rss/', 'https://www.gianlucadimarzio.com', 'giornalista'),
  r('sky-mercato', 'Sky Sport', 'https://sport.sky.it/rss/sport_calcio_calciomercato.xml', 'https://sport.sky.it'),
  r('sky-calcio', 'Sky Sport', 'https://sport.sky.it/rss/sport_calcio.xml', 'https://sport.sky.it'),
  r('gazzetta', 'La Gazzetta dello Sport', 'https://www.gazzetta.it/dynamic-feed/rss/section/Calcio.xml', 'https://www.gazzetta.it', 'testata', { attiva: false, nota: 'Spenta in partenza: il sito pone limiti ad alcuni programmi automatici. Si accende dal pannello.' }),
  r('corsport-mercato', 'Corriere dello Sport', 'https://www.corrieredellosport.it/rss/calcio/calcio-mercato', 'https://www.corrieredellosport.it'),
  r('corsport', 'Corriere dello Sport', 'https://www.corrieredellosport.it/rss/calcio', 'https://www.corrieredellosport.it'),
  r('tuttosport-mercato', 'Tuttosport', 'https://www.tuttosport.com/rss/calcio/calciomercato', 'https://www.tuttosport.com'),
  r('tuttosport', 'Tuttosport', 'https://www.tuttosport.com/rss/calcio', 'https://www.tuttosport.com'),
  y('sportmediaset', 'Sport Mediaset', 'UCkPszdM92hJhZ9h6_WyPYAw', 'testata', { solo_calcio: false }),
  r('tmw', 'TuttoMercatoWeb', 'https://www.tuttomercatoweb.com/rss/', 'https://www.tuttomercatoweb.com'),
  r('ansa', 'ANSA', 'https://www.ansa.it/sito/notizie/sport/calcio/calcio_rss.xml', 'https://www.ansa.it'),
  r('bbc', 'BBC Sport', 'https://feeds.bbci.co.uk/sport/football/rss.xml', 'https://www.bbc.co.uk/sport/football', 'testata', { lingua: 'en' }),
  r('guardian', 'The Guardian', 'https://www.theguardian.com/football/transfer-window/rss', 'https://www.theguardian.com/football', 'testata', { lingua: 'en' }),
  club('sampdoria', 'Sampdoria', 'https://www.sampdoria.it/feed/', 'https://www.sampdoria.it'), club('bologna', 'Bologna', 'https://www.bolognafc.it/feed/', 'https://www.bolognafc.it'),
  club('cremonese', 'Cremonese', 'https://uscremonese.it/feed/', 'https://uscremonese.it'), club('genoa', 'Genoa', 'https://genoacfc.it/feed/', 'https://genoacfc.it'),
  club('lecce', 'Lecce', 'https://uslecce.it/feed/', 'https://uslecce.it'), club('sassuolo', 'Sassuolo', 'https://www.sassuolocalcio.it/feed/', 'https://www.sassuolocalcio.it'),
  yclub('inter', 'Inter', 'UCvXzEblUa0cfny4HAJ_ZOWw'), yclub('milan', 'Milan', 'UCKcx1uK38H4AOkmfv4ywlrg'), yclub('juventus', 'Juventus', 'UCLzKhsxrExAC6yAdtZ-BOWw', 'en'),
  yclub('roma', 'Roma', 'UCLttSYJ6kPtlcurY96kXkQw'), yclub('lazio', 'Lazio', 'UCVtDCsB0UlIkDn2kjsva3WA'), yclub('atalanta', 'Atalanta', 'UC0R-isVeRhMDe3vFTWP5Spg'), yclub('udinese', 'Udinese', 'UCbz89vmhZ0uerNuVKxur9lA'),
  yclub('parma', 'Parma', 'UCXKXzx4PG8dcqExNJ5npUkg'), yclub('verona', 'Hellas Verona', 'UCquN7Rmr2Hw-b3UkhtAMp_w'),
  yclub('real-madrid', 'Real Madrid', 'UCWV3obpZVGgJ3j9FVhEjF2Q', 'en'), yclub('barcellona', 'Barcellona', 'UC14UlmYlSNiQCBe9Eookf_A', 'en'), yclub('atletico-madrid', 'Atlético Madrid', 'UCuzKFwdh7z2GHcIOX_tXgxA', 'en'),
  yclub('manchester-city', 'Manchester City', 'UCkzCjdRMrW2vXLx8mvPVLdQ', 'en'), yclub('manchester-united', 'Manchester United', 'UC6yW44UGJJBvYTlfC7CRg2Q', 'en'), yclub('liverpool', 'Liverpool', 'UC9LQwHZoucFT94I2h6JOcjw', 'en'),
  yclub('bayern', 'Bayern Monaco', 'UCZkcxFIsqW5htimoUQKA0iA', 'en'), yclub('dortmund', 'Borussia Dortmund', 'UCK8rTVgp3-MebXkmeJcQb1Q', 'en'), yclub('psg', 'PSG', 'UCt9a_qP9CqHCNwilf-iULag', 'en'),
  y('legaseriea', 'Lega Serie A (canale ufficiale)', 'UCBJeMCIeLQos7wacox4hmLQ', 'competizione', { lingua: 'en', minuti: 60 }), y('uefa', 'UEFA (canale ufficiale)', 'UCyGa1YEx9ST66rYrJTGIKOw', 'competizione', { lingua: 'en', minuti: 60 }),
  y('premier', 'Premier League (canale ufficiale)', 'UCG5qGWdu8nIRZqJ_GgDwQ-w', 'competizione', { lingua: 'en', minuti: 60 }),
];
// Siti dei club: un trasferimento d'archivio con rimando a uno di questi è "verificato".
export const TESTATE_ARCHIVIO = /(^|\.)(bbc\.co\.uk|bbc\.com|skysports\.com|nytimes\.com|theguardian\.com|football-italia\.net|tuttomercatoweb\.com|gianlucadimarzio\.com|sky\.it|gazzetta\.it|calciomercato\.com|transfermarkt\.[a-z.]+|twitter\.com|x\.com|instagram\.com|facebook\.com|espn\.[a-z.]+|lequipe\.fr|goal\.com|marca\.com|as\.com|kicker\.de|youtube\.com|wikipedia\.org|archive\.org|hulldailymail\.co\.uk|standard\.co\.uk|telegraph\.co\.uk|independent\.co\.uk|yahoo\.com|itv\.com|reuters\.com)$/;
