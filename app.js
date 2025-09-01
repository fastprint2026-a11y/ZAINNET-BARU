const BINANCE_API = "https://api.binance.com/api/v3";
let scanning = false;
let chart;

function log(msg) {
  const logs = document.getElementById("logs");
  logs.textContent += msg + "\n";
  logs.scrollTop = logs.scrollHeight;
}

async function getTopUSDT(n=50) {
  const res = await fetch(`${BINANCE_API}/ticker/24hr`);
  const data = await res.json();
  return data
    .filter(d => d.symbol.endsWith("USDT"))
    .sort((a,b)=>parseFloat(b.quoteVolume)-parseFloat(a.quoteVolume))
    .slice(0,n)
    .map(d=>d.symbol);
}

async function getCandles(symbol, interval="4h", limit=300) {
  const res = await fetch(`${BINANCE_API}/klines?symbol=${symbol}&interval=${interval}&limit=${limit}`);
  return await res.json();
}

function sma(data, len) {
  if (data.length < len) return null;
  return data.slice(-len).reduce((a,b)=>a+b,0)/len;
}

function analyze(symbol, candles, modal, riskPercent) {
  const closes = candles.map(c => parseFloat(c[4]));
  const last = closes[closes.length-1];
  const high = Math.max(...closes);
  const low = Math.min(...closes);

  const fib236 = high - 0.236*(high-low);
  const fib618 = high - 0.618*(high-low);
  const ma50 = sma(closes,50);
  const ma200 = sma(closes,200);

  let signal="NETRAL ?", cls="signal-neutral", reasons=[];
  if (ma50 && ma200) {
    if (ma50>ma200 && last>fib236) {
      signal="LONG ??"; cls="signal-long";
      reasons.push("Golden Cross MA50>MA200");
      reasons.push("Harga di atas Fib 0.236");
    } else if (ma50<ma200 && last<fib618) {
      signal="SHORT ??"; cls="signal-short";
      reasons.push("Death Cross MA50<MA200");
      reasons.push("Harga di bawah Fib 0.618");
    }
  }

  const risk = last*(riskPercent/100);
  const stop = (last-risk).toFixed(2);
  const target = (last+(risk*3)).toFixed(2);

  return {symbol,last,signal,cls,ma50,ma200,fib236,fib618,stopLoss:stop,takeProfit:target,reasons};
}

function updateTable(results) {
  const tbody = document.getElementById("results");
  tbody.innerHTML="";
  results.forEach(r=>{
    tbody.innerHTML+=`
      <tr>
        <td>${r.symbol}</td>
        <td>${r.last.toFixed(2)}</td>
        <td class="${r.cls}">${r.signal}</td>
        <td>${r.stopLoss}</td>
        <td>${r.takeProfit}</td>
        <td><button onclick='showDetail(${JSON.stringify(r)})'>??</button></td>
      </tr>`;
  });
}

function showDetail(r) {
  alert(`${r.symbol}
Harga: ${r.last}
MA50: ${r.ma50}, MA200: ${r.ma200}
Fib 0.236: ${r.fib236}, 0.618: ${r.fib618}
Signal: ${r.signal}
SL: ${r.stopLoss}, TP: ${r.takeProfit}
Alasan: ${r.reasons.join(", ")}
  `);
  drawChart(r.symbol);
}

async function drawChart(symbol) {
  const interval=document.getElementById("timeframe").value;
  const candles = await getCandles(symbol,interval,100);
  const ohlc = candles.map(c=>({
    x:new Date(c[0]),
    o:+c[1],h:+c[2],l:+c[3],c:+c[4]
  }));

  const ctx=document.getElementById("chart").getContext("2d");
  if(chart) chart.destroy();
  chart=new Chart(ctx,{
    type:"candlestick",
    data:{datasets:[{label:symbol,data:ohlc}]},
    options:{responsive:true}
  });
}

async function scan() {
  scanning=true;
  log("Mulai scan...");
  const topN=parseInt(document.getElementById("topN").value);
  const interval=document.getElementById("timeframe").value;
  const modal=parseFloat(document.getElementById("modal").value);
  const risk=parseFloat(document.getElementById("risk").value);

  const pairs=await getTopUSDT(topN);
  let results=[];
  for(const p of pairs){
    if(!scanning) break;
    try {
      const candles=await getCandles(p,interval,300);
      const r=analyze(p,candles,modal,risk);
      results.push(r);
      log(`? ${p} dianalisa`);
    } catch(e) {
      log(`? Gagal ${p}`);
    }
  }
  updateTable(results);
  saveHistory(results);
  log("Scan selesai.");
}

function saveHistory(results) {
  let history=JSON.parse(localStorage.getItem("scanHistory")||"[]");
  history.push({time:new Date().toLocaleString(),results});
  localStorage.setItem("scanHistory",JSON.stringify(history));
  updateHistory(history);
}

function updateHistory(history) {
  const list=document.getElementById("historyList");
  list.innerHTML="";
  history.forEach(h=>{
    list.innerHTML+=`<li>${h.time} - ${h.results.length} pairs</li>`;
  });
}

document.getElementById("scanBtn").onclick=scan;
document.getElementById("stopBtn").onclick=()=>{scanning=false;};
document.getElementById("clearHistory").onclick=()=>{
  localStorage.removeItem("scanHistory");
  updateHistory([]);
};
document.getElementById("downloadHistory").onclick=()=>{
  const history=localStorage.getItem("scanHistory")||"[]";
  const blob=new Blob([history],{type:"application/json"});
  const url=URL.createObjectURL(blob);
  const a=document.createElement("a");
  a.href=url;a.download="history.json";a.click();
};
updateHistory(JSON.parse(localStorage.getItem("scanHistory")||"[]"));
