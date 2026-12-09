/* =========================================================
   FlowMind Charts — ECharts helpers with theme sync
   ========================================================= */
(function (global) {
  "use strict";

  var registry = [];

  function cssVar(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  }

  function palette() {
    return [
      cssVar("--chart-1") || "#1d4ed8",
      cssVar("--chart-2") || "#22b8cf",
      cssVar("--chart-3") || "#7c5cfc",
      cssVar("--chart-4") || "#f59f00",
      cssVar("--chart-5") || "#12b76a"
    ];
  }

  function baseColors() {
    return {
      text: cssVar("--text") || "#0e1729",
      textSecondary: cssVar("--text-secondary") || "#4b5a72",
      textTertiary: cssVar("--text-tertiary") || "#8492a6",
      border: cssVar("--border") || "#e7ebf3",
      surface: cssVar("--surface") || "#fff",
      brand: cssVar("--brand-600") || "#1d4ed8"
    };
  }

  function mount(el, factory) {
    if (!el || !global.echarts) return null;
    var existing = registry.filter(function (r) { return r.el === el; })[0];
    if (existing) {
      existing.factory = factory;
      existing.chart.setOption(factory({ palette: palette(), base: baseColors() }), true);
      return existing.chart;
    }
    var chart = global.echarts.init(el, null, { renderer: "canvas" });
    var entry = { el: el, chart: chart, factory: factory };
    chart.setOption(factory({ palette: palette(), base: baseColors() }), true);
    registry.push(entry);
    return chart;
  }

  function refreshAll() {
    registry = registry.filter(function (r) {
      if (!document.body.contains(r.el)) return false;
      r.chart.dispose();
      var chart = global.echarts.init(r.el, null, { renderer: "canvas" });
      r.chart = chart;
      chart.setOption(r.factory({ palette: palette(), base: baseColors() }), true);
      return true;
    });
  }

  function lineArea(el, options) {
    options = options || {};
    return mount(el, function (ctx) {
      var p = ctx.palette;
      var b = ctx.base;
      return {
        color: p,
        grid: { left: 8, right: 12, top: 18, bottom: 4, containLabel: true },
        tooltip: {
          trigger: "axis",
          backgroundColor: b.surface,
          borderColor: b.border,
          borderWidth: 1,
          padding: [9, 12],
          textStyle: { color: b.text, fontSize: 12 },
          extraCssText: "box-shadow: 0 10px 28px rgba(16,24,40,.14); border-radius: 10px;",
          axisPointer: { type: "line", lineStyle: { color: b.border, width: 1 } }
        },
        legend: {
          show: true,
          right: 0,
          top: 0,
          icon: "roundRect",
          itemWidth: 8,
          itemHeight: 8,
          itemGap: 16,
          textStyle: { color: b.textTertiary, fontSize: 11 }
        },
        xAxis: {
          type: "category",
          boundaryGap: false,
          data: options.days,
          axisLine: { lineStyle: { color: b.border } },
          axisTick: { show: false },
          axisLabel: { color: b.textTertiary, fontSize: 11, margin: 12 }
        },
        yAxis: {
          type: "value",
          splitNumber: 3,
          axisLabel: { color: b.textTertiary, fontSize: 11 },
          splitLine: { lineStyle: { color: b.border, type: "dashed" } }
        },
        series: (options.series || []).map(function (s, i) {
          return {
            name: s.name,
            type: "line",
            smooth: 0.38,
            symbol: "circle",
            symbolSize: 6,
            showSymbol: false,
            data: s.data,
            lineStyle: { width: 2.4, color: p[i] },
            itemStyle: { color: p[i], borderColor: b.surface, borderWidth: 2 },
            areaStyle: {
              color: {
                type: "linear",
                x: 0, y: 0, x2: 0, y2: 1,
                colorStops: [
                  { offset: 0, color: hexToRgba(p[i], 0.22) },
                  { offset: 1, color: hexToRgba(p[i], 0.01) }
                ]
              }
            }
          };
        })
      };
    });
  }

  function donut(el, options) {
    options = options || {};
    return mount(el, function (ctx) {
      var p = ctx.palette;
      var b = ctx.base;
      return {
        color: p,
        tooltip: {
          trigger: "item",
          backgroundColor: b.surface,
          borderColor: b.border,
          textStyle: { color: b.text, fontSize: 12 },
          extraCssText: "border-radius:10px;box-shadow:0 10px 28px rgba(16,24,40,.14);"
        },
        legend: {
          orient: "vertical",
          right: 0,
          top: "center",
          icon: "circle",
          itemWidth: 8,
          itemHeight: 8,
          itemGap: 12,
          textStyle: { color: b.textSecondary, fontSize: 11.5 }
        },
        series: [
          {
            type: "pie",
            radius: ["58%", "78%"],
            center: ["34%", "50%"],
            avoidLabelOverlap: true,
            itemStyle: { borderColor: b.surface, borderWidth: 3, borderRadius: 4 },
            label: { show: false },
            emphasis: { scale: true, scaleSize: 4 },
            data: options.data || []
          }
        ]
      };
    });
  }

  function bars(el, options) {
    options = options || {};
    return mount(el, function (ctx) {
      var p = ctx.palette;
      var b = ctx.base;
      return {
        color: p,
        grid: { left: 8, right: 12, top: 16, bottom: 4, containLabel: true },
        tooltip: {
          trigger: "axis",
          axisPointer: { type: "shadow" },
          backgroundColor: b.surface,
          borderColor: b.border,
          textStyle: { color: b.text, fontSize: 12 },
          extraCssText: "border-radius:10px;box-shadow:0 10px 28px rgba(16,24,40,.14);"
        },
        xAxis: {
          type: "category",
          data: options.categories || [],
          axisLine: { lineStyle: { color: b.border } },
          axisTick: { show: false },
          axisLabel: { color: b.textTertiary, fontSize: 11 }
        },
        yAxis: {
          type: "value",
          splitNumber: 3,
          axisLabel: { color: b.textTertiary, fontSize: 11 },
          splitLine: { lineStyle: { color: b.border, type: "dashed" } }
        },
        series: (options.series || []).map(function (s, i) {
          return {
            name: s.name,
            type: "bar",
            barWidth: 12,
            itemStyle: { color: p[i], borderRadius: [4, 4, 0, 0] },
            data: s.data
          };
        })
      };
    });
  }

  function hexToRgba(hex, alpha) {
    hex = (hex || "").replace("#", "").trim();
    if (hex.length === 3) {
      hex = hex.charAt(0) + hex.charAt(0) + hex.charAt(1) + hex.charAt(1) + hex.charAt(2) + hex.charAt(2);
    }
    var r = parseInt(hex.slice(0, 2), 16) || 29;
    var g = parseInt(hex.slice(2, 4), 16) || 78;
    var b = parseInt(hex.slice(4, 6), 16) || 216;
    return "rgba(" + r + "," + g + "," + b + "," + alpha + ")";
  }

  global.addEventListener("flowmind:theme", function () {
    setTimeout(refreshAll, 40);
  });

  var resizeTimer = null;
  global.addEventListener("resize", function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () {
      registry.forEach(function (r) {
        if (r.chart) r.chart.resize();
      });
    }, 120);
  });

  global.FMCharts = { lineArea: lineArea, donut: donut, bars: bars, refreshAll: refreshAll };
})(window);
