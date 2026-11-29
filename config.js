// Public CORS proxies, tried in order. Browsers can't read other sites directly,
// so searches and explanation pages go through these. Add your own proxy first for reliability.
const DEFAULTS = {
  proxies: [
    "https://api.allorigins.win/raw?url=",
    "https://corsproxy.io/?url=",
    "https://api.codetabs.com/v1/proxy/?quest="
  ]
};
