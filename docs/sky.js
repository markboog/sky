/* Shared by the Android widget and the browser. Times are UTC milliseconds. */
function sky(lat, lon, timestamp) {
  var a = Astronomy, observer = new a.Observer(lat, lon, 0);
  var now = new Date(timestamp), hour = 3600000;
  var phase = a.MoonPhase(now);
  var phases = ['New moon','Thin crescent, growing','Half moon, growing','Nearly full, growing',
    'Full moon','Past full, shrinking','Half moon, shrinking','Thin crescent, shrinking'];
  var result = {angle:phase,phase: phases[Math.round(phase / 45) % 8],
    light: Math.round(100 * a.Illumination('Moon', now).phase_fraction),
    planets: [], events: []};
  function position(body, time) {
    var e = a.Equator(body, time, observer, true, true);
    return a.Horizon(time, observer, e.ra, e.dec, 'normal');
  }
  function rise(body, direction) {
    var t = a.SearchRiseSet(body, observer, direction, now, 2);
    return t ? +t.date : null;
  }
  result.sunrise = rise('Sun', 1);
  result.sunset = rise('Sun', -1);
  result.moonrise = rise('Moon', 1);
  result.moonset = rise('Moon', -1);
  [['sunrise','Sun'],['sunset','Sun'],['moonrise','Moon'],['moonset','Moon']].forEach(function(pair){
    if (result[pair[0]]) result[pair[0]+'Azimuth'] = Math.round(position(pair[1],new Date(result[pair[0]])).azimuth);
  });
  var dirs = ['N','NE','E','SE','S','SW','W','NW'];
  var bodies = ['Mercury','Venus','Mars','Jupiter','Saturn'];
  var night = [];
  var start = position('Sun',now).altitude < -6 ? timestamp : result.sunset;
  if (start) {
    for (var n=0; n<=144; n++) {
      var t = new Date(start+n*600000);
      if (position('Sun',t).altitude <= -6) night.push(t);
      else if (night.length) break;
    }
  }
  bodies.forEach(function(body) {
    if (a.AngleFromSun(body, now) < 10) return;
    var window = null;
    for (var i=0; i<night.length; i++) {
      var p = position(body, night[i]);
      if (p.altitude >= 5) {
        if (!window) window = {body:body, from:+night[i], azimuth:Math.round(p.azimuth), direction:dirs[Math.round(p.azimuth/45)%8]};
        window.until = +night[i];
      } else if (window) break;
    }
    if (window && window.until > window.from) result.planets.push(window);
  });
  result.planets.sort(function(x,y){return x.from-y.from;});
  function event(name, time, azimuth) {
    if (time >= timestamp && time <= timestamp+48*hour) result.events.push({name:name,time:time,azimuth:azimuth});
  }
  var q = a.SearchMoonQuarter(now);
  event(['New moon','First half moon','Full moon','Last half moon'][q.quarter],+q.time.date);
  var apsis = a.SearchLunarApsis(now);
  event(apsis.kind === 0 ? 'Moon closest to Earth' : 'Moon farthest from Earth',+apsis.time.date);
  [0,90,180,270].forEach(function(deg,i) {
    var e = a.SearchSunLongitude(deg,now,2);
    if(e) event(['March equinox','June solstice','September equinox','December solstice'][i],+e.date);
  });
  function separation(body, time) {
    return a.AngleBetween(a.GeoVector('Moon',time,true),a.GeoVector(body,time,true));
  }
  bodies.forEach(function(body) {
    var prev = separation(body,now), current = separation(body,new Date(timestamp+hour));
    for(var i=2;i<=49;i++) {
      var next = separation(body,new Date(timestamp+i*hour));
      if(current<prev && current<=next && current<6) {
        var when = timestamp+(i-1)*hour;
        var view = position(body,new Date(when));
        var visible = view.altitude>0 && position('Sun',new Date(when)).altitude<0;
        event('Moon near '+body+(visible?' · '+dirs[Math.round(view.azimuth/45)%8]:' (poor visibility)'),when,visible?Math.round(view.azimuth):undefined);
      }
      prev=current;
      current=next;
    }
  });
  result.events.sort(function(x,y){return x.time-y.time;});
  return result;
}
function weatherCode(code) {
  var names = {0:'Clear',1:'Mostly clear',2:'Partly cloudy',3:'Overcast',45:'Fog',48:'Freezing fog',
    51:'Light drizzle',53:'Drizzle',55:'Heavy drizzle',56:'Freezing drizzle',57:'Freezing drizzle',
    61:'Light rain',63:'Rain',65:'Heavy rain',66:'Freezing rain',67:'Freezing rain',71:'Light snow',
    73:'Snow',75:'Heavy snow',77:'Snow grains',80:'Light showers',81:'Showers',82:'Heavy showers',
    85:'Snow showers',86:'Heavy snow showers',95:'Thunderstorms',96:'Storms with hail',99:'Storms with hail'};
  return names[code] || 'Unknown';
}
var forecastUrl = 'https://api.open-meteo.com/v1/forecast?current=temperature_2m,apparent_temperature,cloud_cover,weather_code,wind_speed_10m,wind_gusts_10m,relative_humidity_2m,dew_point_2m,visibility,surface_pressure,precipitation,uv_index,is_day&hourly=temperature_2m,precipitation_probability,weather_code,is_day&daily=temperature_2m_max,temperature_2m_min,weather_code,precipitation_probability_max,sunrise,sunset,uv_index_max,precipitation_sum,wind_speed_10m_max,wind_gusts_10m_max,apparent_temperature_max,apparent_temperature_min&precipitation_unit=inch&forecast_days=7&temperature_unit=fahrenheit&wind_speed_unit=mph&timeformat=unixtime';
if (typeof module !== 'undefined') module.exports = {sky:sky,weatherCode:weatherCode};

