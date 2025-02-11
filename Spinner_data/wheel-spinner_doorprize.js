// Pastikan Anda sudah menambahkan script ini di HTML:
// <script src="xlsx.full.min.js"></script>

let padding,
  data = [],
  svg,
  pie,
  vis,
  container,
  arcs,
  arc;
let audio = new Audio("./Spinner_data/spinner_mp3");
let color = d3.scale.category20();
let oldrotation = 0,
  picked = 100000,
  oldpick = [];

// Fungsi untuk mengambil data dari Excel
const getItemData = async () => {
  try {
    const response = await fetch("./Spinner_data/data_penerima.xlsx");
    const dataBuffer = await response.arrayBuffer();
    let workbook = XLSX.read(dataBuffer, { type: "array" });
    let sheet = workbook.Sheets[workbook.SheetNames[0]];
    let jsonData = XLSX.utils.sheet_to_json(sheet);

    console.log("Data loaded:", jsonData);
    return jsonData.map((e) => ({ label: e.Name, loc: e.Loc }));
  } catch (error) {
    console.error("Error loading data_penerima.xlsx:", error);
    return [];
  }
};

// Fungsi untuk memuat data dan menggambar ulang spinner
async function loadExcelData() {
  data = await getItemData();
  if (data.length === 0) {
    console.error("No data loaded!");
    return;
  }
  reset();
}

// Fungsi untuk menggambar ulang spinner
function reset() {
  let fixer = window.innerWidth <= 1400 ? 60 : 250;
  padding = { top: 20, right: 40, bottom: 0, left: 0 };
  let w = window.innerWidth / 2 - fixer - padding.left - padding.right;
  let h = window.innerWidth / 2 - fixer - padding.top - padding.bottom;
  let r = Math.min(w, h) / 2;

  oldrotation = 0;
  picked = 100000;
  oldpick = [];

  d3.select("#chart").html("");
  svg = d3
    .select("#chart")
    .append("svg")
    .attr("width", w + padding.left + padding.right)
    .attr("height", h + padding.top + padding.bottom);

  container = svg
    .append("g")
    .attr("class", "chartholder")
    .attr(
      "transform",
      `translate(${w / 2 + padding.left},${h / 2 + padding.top})`
    );

  vis = container.append("g");
  pie = d3.layout
    .pie()
    .sort(null)
    .value(() => 1);
  arc = d3.svg.arc().outerRadius(r);

  arcs = vis
    .selectAll("g.slice")
    .data(pie(data))
    .enter()
    .append("g")
    .attr("class", "slice");

  arcs
    .append("path")
    .attr("fill", (d, i) => color(i))
    .attr("d", arc);

  arcs
    .append("text")
    .attr("transform", (d) => {
      d.innerRadius = 0;
      d.outerRadius = r;
      d.angle = (d.startAngle + d.endAngle) / 2;
      return `rotate(${(d.angle * 180) / Math.PI - 90})translate(${
        d.outerRadius - 10
      })`;
    })
    .attr("text-anchor", "end")
    .text((d, i) => data[i].label);

  container.on("click", spin);
}

// Fungsi untuk memutar spinner
function spin() {
  if (data.length <= 1) return;
  container.on("click", null);

  let ps = 360 / data.length;
  let rng = Math.floor(Math.random() * 1440 + 360);
  let rotation = Math.round(rng / ps) * ps;

  picked = Math.round(data.length - (rotation % 360) / ps);
  picked = picked >= data.length ? picked % data.length : picked;
  oldpick.push(picked);
  rotation += 90 - Math.round(ps / 2);

  vis
    .transition()
    .duration(8000)
    .attrTween("transform", () => {
      let i = d3.interpolate((oldrotation % 360) - 360, rotation);
      return (t) => `rotate(${i(t)})`;
    })
    .each("end", () => {
      Swal.fire({
        title: `Congratulations 🥳🥳🎉<br/><br/>${data[picked].label}<br />from ${data[picked].loc}<br/><br/>you got<br/>{prize}`,
        width: 600,
        padding: "3em",
        showDenyButton: true,
        confirmButtonText: "Remove this result",
        denyButtonText: "Don't Remove",
        backdrop: `rgba(0,0,0,0.6) url("${fw}") left top`,
      }).then((result) => {
        if (!data[picked]) {
          stopAudio();
          reset();
          return;
        }
        audio.pause();
        if (result.isConfirmed) {
          $(".spinNameSelected").append(`<div>${data[picked].label}</div>`);
          $(".spinName").find("div")[picked].remove();
          data.splice(picked, 1);
          reset();
        }
      });

      oldrotation = rotation;
      stopAudio();
      container.on("click", spin);
    });
}

// Fungsi untuk menghentikan audio
function stopAudio() {
  if (!audio.paused) {
    audio.pause();
    audio.currentTime = 0;
  }
}

// Memuat data saat halaman siap
$(document).ready(() => {
  loadExcelData();
});
