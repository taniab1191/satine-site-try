/* SATINÉ — Лабораторна робота №4: React + OpenWeatherMap API (Skin Weather) */
(function () {
  'use strict';

  const OWM_API_KEY = '85fbb44f633e9b0581cbf8d6b5c4fbba';
  const REQUEST_TIMEOUT_MS = 8000;

  const { useState, useEffect, useRef, createElement: h } = React;

  function buildSkincareTips(weather) {
    const tips = [];
    const temp = weather.temp;
    const humidity = weather.humidity;
    const windKmh = weather.windKmh;

    if (temp <= 5) {
      tips.push({
        tag: 'Холод',
        text: 'Низька температура може посилювати сухість шкіри — обирайте м’яке очищення та живильні текстури для захисту бар’єра.'
      });
    } else if (temp >= 25) {
      tips.push({
        tag: 'Спека',
        text: 'У теплу погоду комфортніші легкі текстури, делікатне очищення та обов’язковий сонцезахист удень.'
      });
    } else {
      tips.push({
        tag: 'Баланс',
        text: 'Помірна температура сприятлива для базового зволоження та підтримки природного захисного бар’єра шкіри.'
      });
    }

    if (humidity < 40) {
      tips.push({
        tag: 'Сухе повітря',
        text: 'Знижена вологість сприяє втраті вологи — додайте зволожувальні засоби та підтримуйте комфорт шкіри.'
      });
    } else if (humidity > 75) {
      tips.push({
        tag: 'Вологість',
        text: 'Висока вологість повітря — багатьом шкірам комфортніші неважкі текстури без перевантаження.'
      });
    }

    if (windKmh >= 20) {
      tips.push({
        tag: 'Вітер',
        text: 'Помітний вітер може викликати подразнення та сухість — зробіть акцент на делікатному догляді та захисті бар’єра.'
      });
    }

    return tips.slice(0, 3);
  }

  function groupDailyForecast(list) {
    const byDay = {};
    const dayNames = ['НД', 'ПН', 'ВТ', 'СР', 'ЧТ', 'ПТ', 'СБ'];

    for (let i = 0; i < list.length; i += 1) {
      const item = list[i];
      const dateStr = item.dt_txt.slice(0, 10);
      if (!byDay[dateStr]) {
        const d = new Date(dateStr + 'T12:00:00');
        byDay[dateStr] = {
          date: dateStr,
          label: dayNames[d.getDay()],
          min: item.main.temp_min,
          max: item.main.temp_max,
          desc: item.weather && item.weather[0] ? item.weather[0].description : '',
          icon: item.weather && item.weather[0] ? item.weather[0].icon : '01d'
        };
      } else {
        if (item.main.temp_min < byDay[dateStr].min) {
          byDay[dateStr].min = item.main.temp_min;
        }
        if (item.main.temp_max > byDay[dateStr].max) {
          byDay[dateStr].max = item.main.temp_max;
        }
      }
    }

    return Object.keys(byDay)
      .slice(0, 5)
      .map(function (k) {
        return byDay[k];
      });
  }

  function SearchBar(props) {
    return h(
      'form',
      { className: 'sw-search-form', onSubmit: props.onSubmit },
      h(
        'label',
        { htmlFor: 'sw-city-input', className: 'account-label' },
        'Місто для прогнозу та догляду'
      ),
      h(
        'div',
        { className: 'sw-search-row clearfix' },
        h('input', {
          id: 'sw-city-input',
          type: 'text',
          className: 'account-input sw-city-input',
          value: props.cityInput,
          onChange: function (e) {
            props.onCityChange(e.target.value);
          },
          placeholder: 'Наприклад, Kyiv, Lviv, Dnipro',
          disabled: props.loading,
          required: true
        }),
        h(
          'button',
          {
            type: 'submit',
            className: 'account-btn account-btn-primary sw-search-btn',
            disabled: props.loading
          },
          props.loading ? 'Завантаження...' : 'Оновити прогноз'
        )
      )
    );
  }

  function LoadingView() {
    return h(
      'div',
      { className: 'sw-state-box sw-loading-box', role: 'status', 'aria-live': 'polite' },
      h('div', { className: 'sw-loader', 'aria-hidden': 'true' }),
      h('p', { className: 'sw-state-text' }, 'Отримуємо дані погоди та формуємо підказки з догляду...')
    );
  }

  function ErrorView(props) {
    return h(
      'div',
      { className: 'sw-state-box sw-error-box', role: 'alert' },
      h('p', { className: 'sw-error-title' }, props.error.title),
      h('p', { className: 'sw-state-text' }, props.error.message),
      props.onRetry
        ? h(
            'button',
            {
              type: 'button',
              className: 'account-btn account-btn-outline account-btn-sm',
              onClick: props.onRetry
            },
            'Спробувати ще раз'
          )
        : null
    );
  }

  function CurrentWeatherCard(props) {
    const w = props.weather;
    return h(
      'div',
      { className: 'sw-current-card clearfix' },
      h(
        'div',
        { className: 'sw-current-main' },
        h('p', { className: 'sw-kicker' }, 'LIVE SKIN WEATHER'),
        h('h3', { className: 'sw-city-heading' }, w.cityName + (w.country ? ', ' + w.country : '')),
        h('p', { className: 'sw-temp-big' }, Math.round(w.temp) + '°C'),
        h('p', { className: 'sw-desc' }, w.description + ' · Відчувається як ' + Math.round(w.feelsLike) + '°C')
      ),
      h(
        'div',
        { className: 'sw-metrics-grid' },
        h(
          'div',
          { className: 'sw-metric-item' },
          h('span', { className: 'sw-metric-label' }, 'Вологість'),
          h('strong', { className: 'sw-metric-val' }, w.humidity + '%')
        ),
        h(
          'div',
          { className: 'sw-metric-item' },
          h('span', { className: 'sw-metric-label' }, 'Вітер'),
          h('strong', { className: 'sw-metric-val' }, w.windKmh + ' км/год')
        )
      )
    );
  }

  function ForecastGrid(props) {
    return h(
      'div',
      { className: 'sw-forecast-block' },
      h('h3', { className: 'account-subsection-title' }, 'Прогноз на кілька днів'),
      h(
        'div',
        { className: 'sw-forecast-list clearfix' },
        props.days.map(function (day) {
          return h(
            'article',
            { key: day.date, className: 'sw-day-card' },
            h('p', { className: 'sw-day-name' }, day.label),
            h('p', { className: 'sw-day-date' }, day.date.slice(5)),
            h('img', {
              src: 'https://openweathermap.org/img/wn/' + day.icon + '.png',
              alt: day.desc,
              width: 44,
              height: 44,
              className: 'sw-day-icon'
            }),
            h('p', { className: 'sw-day-temps' }, Math.round(day.max) + '° / ' + Math.round(day.min) + '°'),
            h('p', { className: 'sw-day-desc' }, day.desc)
          );
        })
      )
    );
  }

  function SkincareAdvice(props) {
    return h(
      'div',
      { className: 'sw-advice-block' },
      h('h3', { className: 'account-subsection-title' }, 'Рекомендації з догляду SATINÉ'),
      h(
        'div',
        { className: 'sw-tips-list' },
        props.tips.map(function (tip, idx) {
          return h(
            'div',
            { key: idx, className: 'sw-tip-item' },
            h('span', { className: 'sw-tip-badge' }, tip.tag),
            h('p', { className: 'sw-tip-text' }, tip.text)
          );
        })
      ),
      h(
        'div',
        { className: 'sw-routine-cta clearfix' },
        h(
          'span',
          { className: 'sw-routine-note' },
          'Загальні підказки щодо комфорту шкіри (не є медичною порадою).'
        ),
        h(
          'a',
          { href: 'catalog/products.html', className: 'account-btn account-btn-sm account-btn-primary' },
          'До каталогу засобів'
        )
      )
    );
  }

  function SkinWeatherWidget() {
    const [cityInput, setCityInput] = useState('Kyiv');
    const [activeCity, setActiveCity] = useState('Kyiv');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    const [weather, setWeather] = useState(null);
    const [forecastDays, setForecastDays] = useState([]);
    const controllerRef = useRef(null);

    async function loadWeather(targetCity) {
      const query = (targetCity || '').trim();
      if (!query) {
        setError({
          title: 'Порожній запит',
          message: 'Введіть назву міста для отримання прогнозу.'
        });
        return;
      }

      if (!OWM_API_KEY || OWM_API_KEY.indexOf('ВСТАВ_СВІЙ') === 0) {
        setError({
          title: 'Не вказано API-ключ',
          message: 'Додайте ваш ключ OpenWeatherMap у змінну OWM_API_KEY у файлі js/skin-weather.js.'
        });
        return;
      }

      if (controllerRef.current) {
        controllerRef.current.abort();
      }
      const controller = new AbortController();
      controllerRef.current = controller;

      const timer = window.setTimeout(function () {
        controller.abort();
      }, REQUEST_TIMEOUT_MS);

      setLoading(true);
      setError(null);

      try {
        const geoUrl =
          'https://api.openweathermap.org/geo/1.0/direct?q=' +
          encodeURIComponent(query) +
          '&limit=1&appid=' +
          encodeURIComponent(OWM_API_KEY);

        const geoRes = await fetch(geoUrl, { signal: controller.signal });
        if (!geoRes.ok) {
          throw new Error('HTTP_' + geoRes.status);
        }
        const geoData = await geoRes.json();
        if (!Array.isArray(geoData) || geoData.length === 0) {
          setError({
            title: 'Місто не знайдено',
            message: 'Перевірте правильність написання назви міста (наприклад, Kyiv або Lviv).'
          });
          setWeather(null);
          setForecastDays([]);
          return;
        }

        const place = geoData[0];
        const forecastUrl =
          'https://api.openweathermap.org/data/2.5/forecast?lat=' +
          encodeURIComponent(place.lat) +
          '&lon=' +
          encodeURIComponent(place.lon) +
          '&units=metric&lang=uk&appid=' +
          encodeURIComponent(OWM_API_KEY);

        const fcRes = await fetch(forecastUrl, { signal: controller.signal });
        if (!fcRes.ok) {
          throw new Error('HTTP_' + fcRes.status);
        }
        const fcData = await fcRes.json();
        if (!fcData || !Array.isArray(fcData.list) || fcData.list.length === 0) {
          throw new Error('EMPTY_FORECAST');
        }

        const first = fcData.list[0];
        const currentInfo = {
          cityName: (place.local_names && place.local_names.uk) || place.name,
          country: place.country || '',
          temp: first.main.temp,
          feelsLike: first.main.feels_like,
          humidity: first.main.humidity,
          windKmh: Math.round((first.wind && first.wind.speed ? first.wind.speed : 0) * 3.6),
          description:
            first.weather && first.weather[0] ? first.weather[0].description : 'Ясно'
        };

        setWeather(currentInfo);
        setForecastDays(groupDailyForecast(fcData.list));
        setActiveCity(query);
      } catch (err) {
        if (err && err.name === 'AbortError') {
          setError({
            title: 'Час очікування вичерпано або запит перервано',
            message: 'Перевірте з’єднання з Інтернетом і спробуйте ще раз.'
          });
        } else {
          setError({
            title: 'Помилка запиту до погодного сервісу',
            message: 'Не вдалося отримати дані від OpenWeatherMap API. Спробуйте пізніше.'
          });
        }
      } finally {
        window.clearTimeout(timer);
        setLoading(false);
      }
    }

    useEffect(function () {
      loadWeather('Kyiv');
      return function () {
        if (controllerRef.current) {
          controllerRef.current.abort();
        }
      };
    }, []);

    function handleSubmit(e) {
      e.preventDefault();
      if (loading) return;
      loadWeather(cityInput);
    }

    const tips = weather ? buildSkincareTips(weather) : [];

    return h(
      'div',
      { className: 'sw-widget' },
      h('h2', { className: 'account-section-title' }, 'Skin Weather'),
      h(
        'p',
        { className: 'account-section-desc' },
        'Прогноз погоди на кілька днів через OpenWeatherMap API та підказки з догляду SATINÉ.'
      ),
      h(SearchBar, {
        cityInput: cityInput,
        onCityChange: setCityInput,
        onSubmit: handleSubmit,
        loading: loading
      }),
      loading
        ? h(LoadingView, null)
        : error
        ? h(ErrorView, {
            error: error,
            onRetry: function () {
              loadWeather(activeCity || cityInput);
            }
          })
        : weather
        ? h(
            React.Fragment,
            null,
            h(CurrentWeatherCard, { weather: weather }),
            h(ForecastGrid, { days: forecastDays }),
            h(SkincareAdvice, { tips: tips })
          )
        : null
    );
  }

  document.addEventListener('DOMContentLoaded', function () {
    const mountNode = document.getElementById('skin-weather-root');
    if (mountNode && window.React && window.ReactDOM) {
      ReactDOM.createRoot(mountNode).render(h(SkinWeatherWidget, null));
    }
  });
})();