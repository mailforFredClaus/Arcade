// Match the nflverse team codes to ESPN artwork and card colors.
export const teams = {
  ARI: ['Arizona Cardinals', '#95223e'], ATL: ['Atlanta Falcons', '#9e1732'],
  BAL: ['Baltimore Ravens', '#5136ac'], BUF: ['Buffalo Bills', '#164aa3'],
  CAR: ['Carolina Panthers', '#0085ca'], CHI: ['Chicago Bears', '#294260'],
  CIN: ['Cincinnati Bengals', '#bb420d'], CLE: ['Cleveland Browns', '#80402a'],
  DAL: ['Dallas Cowboys', '#245084'], DEN: ['Denver Broncos', '#da5410'],
  DET: ['Detroit Lions', '#0076b6'], GB: ['Green Bay Packers', '#21634a'],
  HOU: ['Houston Texans', '#134462'], IND: ['Indianapolis Colts', '#144b88'],
  JAX: ['Jacksonville Jaguars', '#006778'], KC: ['Kansas City Chiefs', '#c71b34'],
  LA: ['Los Angeles Rams', '#0b50b5', 'lar'], LAC: ['Los Angeles Chargers', '#0080c6'],
  LV: ['Las Vegas Raiders', '#455262'], MIA: ['Miami Dolphins', '#008e97'],
  MIN: ['Minnesota Vikings', '#582a90'], NE: ['New England Patriots', '#13385d'],
  NO: ['New Orleans Saints', '#84704b'], NYG: ['New York Giants', '#124bc5'],
  NYJ: ['New York Jets', '#126447'], PHI: ['Philadelphia Eagles', '#00606a'],
  PIT: ['Pittsburgh Steelers', '#47454c'], SEA: ['Seattle Seahawks', '#14496d'],
  SF: ['San Francisco 49ers', '#aa1717'], TB: ['Tampa Bay Buccaneers', '#b21b25'],
  TEN: ['Tennessee Titans', '#2370a6'], WAS: ['Washington Commanders', '#7c1630', 'wsh'],
};

export const logo = team => 'teams/' + (teams[team][2] || team.toLowerCase()) + '.png';
