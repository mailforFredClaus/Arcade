// First Chair: what it's really doing at the resort right now, from
// Open-Meteo (free, no key). Only the resort's own latitude and longitude are
// sent. With no signal the last report is used, or none: the game never waits.

import { store } from '../../../shared/arcade.js';

const KEY = 'firstchair:sky';

export async function conditions(r) {
  const all = store.get(KEY, {}), had = all[r.id];
  if (had && Date.now() - had.at < 20 * 60000) return had;
  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${r.lat}&longitude=${r.lon}&elevation=${Math.round((r.top + r.low) / 2)}`
      + '&current=temperature_2m,weather_code,wind_speed_10m,is_day,snowfall&hourly=snowfall,snow_depth&past_days=1&forecast_days=1&timezone=auto';
    const res = await fetch(url, { signal: AbortSignal.timeout?.(6000) });
    if (!res.ok) throw 0;
    const d = await res.json(), c = d.current, i = Math.max(0, d.hourly.time.findIndex((t) => t > c.time) - 1);
    const fresh = d.hourly.snowfall.slice(Math.max(0, i - 23), i + 1).reduce((a, b) => a + (b || 0), 0);
    const w = { at: Date.now(), c: c.temperature_2m, code: c.weather_code, wind: c.wind_speed_10m, day: c.is_day, fresh, deep: d.hourly.snow_depth[i] || 0, hour: +c.time.slice(11, 13) };
    all[r.id] = w;
    store.set(KEY, all);
    return w;
  } catch {
    return had ? { ...had, old: true } : null;
  }
}

export const skyOf = (w) => (!w ? 'clear' : (w.code >= 71 && w.code <= 77) || w.code >= 85 && w.code <= 86 ? 'snow' : w.code >= 3 ? 'cloudy' : 'clear');
export const timeOf = (w) => (!w ? 'noon' : !w.day ? 'night' : w.hour < 10 ? 'morning' : w.hour >= 15 ? 'sunset' : 'noon');

export function sayWeather(w, us) {
  if (!w) return '';
  const what = w.code >= 95 ? 'Thunderstorm' : w.code >= 85 && w.code <= 86 ? 'Snow showers' : w.code >= 80 ? 'Showers' : w.code >= 71 ? 'Snowing' : w.code >= 61 ? 'Rain' : w.code >= 51 ? 'Drizzle' : w.code >= 45 ? 'Fog' : w.code === 3 ? 'Overcast' : w.code === 2 ? 'Partly cloudy' : w.day ? 'Sunny' : 'Clear night';
  const t = us ? `${Math.round(w.c * 1.8 + 32)}°F` : `${Math.round(w.c)}°C`;
  const snow = us ? w.fresh / 2.54 : w.fresh, bits = [`${t}`, what];
  if (snow >= .5) bits.push(`${Math.round(snow)} ${us ? 'in' : 'cm'} of new snow`);
  else if (w.deep > .05) bits.push(`${Math.round(us ? w.deep * 39.37 : w.deep * 100)} ${us ? 'in' : 'cm'} on the ground`);
  return bits.join(' · ');
}
