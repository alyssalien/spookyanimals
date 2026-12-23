// M5 棲地：平流層的高空電網
// 觀眾走到鏡頭前，ml5 的 bodyPose（身體姿勢偵測）會找到你的鼻子和手腕，
// 鼻子的位置就是「訪客」，手腕用來偵測揮手：
//   慢慢靠近、不亂動 → 電磁氣母好奇，聚過來，一起同步閃光
//   突然大幅度揮動   → 牠們受驚，四散並放出閃電
// 沒有鏡頭或不允許使用時，自動改用滑鼠當訪客（滑鼠快速移動 = 揮動）。
// 鏡頭畫面只在你的瀏覽器裡處理，不會上傳。

let video, bodyPose
let camReady = false
let visitor = null // {x, y}，null 代表沒有人
let lastVisitor = null
let wrists = {} // 左右手腕的位置，用來偵測揮手
let lastWrists = {}
let motion = 0 // 訪客的移動快慢（平滑後）
let flashes = [] // 閃電
let swarm = []
let status = '正在啟動鏡頭…（不允許也沒關係，可以用滑鼠）'

class Medusa {
  constructor() {
    this.pos = createVector(random(width), random(height))
    this.vel = p5.Vector.random2D()
    this.size = random(20, 36)
    this.phase = random(TWO_PI)
  }

  update(all) {
    const near = all.filter(o => o !== this && this.pos.dist(o.pos) < 100)
    const sep = createVector()
    let sum = 0
    for (const o of near) {
      const d = this.pos.dist(o.pos)
      if (d < 45) sep.add(p5.Vector.sub(this.pos, o.pos).div(max(d, 1)))
      sum += sin(o.phase - this.phase)
    }
    this.vel.add(sep.mult(0.05))
    if (near.length) this.phase += (0.04 * sum) / near.length

    if (visitor) {
      const toV = p5.Vector.sub(createVector(visitor.x, visitor.y), this.pos)
      const d = toV.mag()
      if (motion > 14) {
        // 受驚：遠離訪客
        this.vel.add(toV.setMag(-0.35))
      } else if (d > 120) {
        // 好奇：慢慢靠近，但保持一點距離
        this.vel.add(toV.setMag(0.02))
      }
    }

    this.vel.y += sin(frameCount * 0.01 + this.pos.x * 0.01) * 0.003
    this.vel.limit(motion > 14 ? 3.2 : 1.2)
    this.pos.add(this.vel)
    this.phase += motion > 14 ? 0.12 : 0.025

    if (this.pos.x < -40) this.pos.x = width + 40
    if (this.pos.x > width + 40) this.pos.x = -40
    if (this.pos.y < -40) this.pos.y = height + 40
    if (this.pos.y > height + 40) this.pos.y = -40
  }

  show() {
    const f = pow(1 - (this.phase % TWO_PI) / TWO_PI, 4)
    push()
    translate(this.pos.x, this.pos.y)
    rotate(this.vel.heading() + HALF_PI)
    noStroke()
    fill(120, 220, 255, 18 + 70 * f)
    circle(0, 0, this.size * (2.2 + 1.4 * f))
    fill(170, 235, 255, 70 + 120 * f)
    arc(0, 0, this.size, this.size, PI, TWO_PI)
    stroke(150, 230, 255, 60 + 100 * f)
    strokeWeight(1)
    noFill()
    for (let i = -2; i <= 2; i++) {
      const x = (i * this.size) / 5
      const s = sin(frameCount * 0.05 + i + this.phase) * 4
      bezier(x, 0, x + s, this.size * 0.5, x - s, this.size * 0.9, x + s, this.size * 1.3)
    }
    pop()
  }
}

// 一道從天上劈下來的閃電
function addLightning() {
  const pts = [[random(width), 0]]
  while (pts[pts.length - 1][1] < height * 0.8) {
    const [x, y] = pts[pts.length - 1]
    pts.push([x + random(-40, 40), y + random(30, 70)])
  }
  flashes.push({ pts, life: 12 })
}

function setup() {
  createCanvas(windowWidth, windowHeight)
  for (let i = 0; i < 36; i++) swarm.push(new Medusa())

  startCamera() // 不等它完成，畫面先動起來
}

// 啟動鏡頭與 ml5 身體姿勢偵測；任何一步失敗都改用滑鼠
async function startCamera() {
  try {
    // 先確認鏡頭真的能用（使用者按「不允許」會直接跳到 catch）
    const test = await navigator.mediaDevices.getUserMedia({ video: true })
    test.getTracks().forEach(t => t.stop())

    video = createCapture(VIDEO, { flipped: true })
    video.size(640, 480)
    video.hide()

    // 在 p5 第 2 版裡，ml5 要用 await 等模型載入完，才拿得到偵測器
    status = '正在載入身體偵測模型…（可以先用滑鼠）'
    bodyPose = await ml5.bodyPose('MoveNet', { flipped: true })
    bodyPose.detectStart(video, gotPoses)
    camReady = true
    status = '鏡頭已啟動：走到鏡頭前試試看'
  } catch (e) {
    console.warn('鏡頭或模型無法使用：', e)
    status = '沒有鏡頭，改用滑鼠'
  }
}

function gotPoses(results) {
  if (results.length > 0) {
    const nose = results[0].nose
    if (nose && nose.confidence > 0.3) {
      // 鏡頭座標換算成畫布座標
      visitor = toCanvas(nose)
      // 手腕看得清楚才記錄，看不清楚就當作沒有
      wrists = {}
      for (const name of ['left_wrist', 'right_wrist']) {
        const w = results[0][name]
        if (w && w.confidence > 0.3) wrists[name] = toCanvas(w)
      }
      return
    }
  }
  visitor = null
  wrists = {}
}

function toCanvas(point) {
  return { x: (point.x / 640) * width, y: (point.y / 480) * height }
}

function draw() {
  // 沒有鏡頭時用滑鼠當訪客
  if (!camReady && (mouseX !== 0 || mouseY !== 0)) visitor = { x: mouseX, y: mouseY }

  // 計算訪客移動快慢（平滑）
  if (visitor && lastVisitor) {
    // 頭和兩隻手，取動得最快的那一個
    let fastest = dist(visitor.x, visitor.y, lastVisitor.x, lastVisitor.y)
    for (const name in wrists) {
      const a = wrists[name], b = lastWrists[name]
      if (b) fastest = max(fastest, dist(a.x, a.y, b.x, b.y))
    }
    motion = lerp(motion, fastest, 0.2)
  } else {
    motion = lerp(motion, 0, 0.1)
  }
  lastVisitor = visitor ? { ...visitor } : null
  lastWrists = wrists

  // 受驚時放閃電
  if (motion > 14 && frameCount % 10 === 0) addLightning()

  // 背景：高空漸層（線要比間隔粗，不然縫隙會留下殘影）
  strokeWeight(6)
  for (let y = 0; y < height; y += 4) {
    const t = y / height
    stroke(lerp(4, 30, t), lerp(8, 40, t), lerp(24, 80, t))
    line(0, y, width, y)
  }

  for (const m of swarm) m.update(swarm)
  for (const m of swarm) m.show()

  // 閃電
  for (const f of flashes) {
    stroke(230, 245, 255, map(f.life, 0, 12, 0, 255))
    strokeWeight(2)
    noFill()
    beginShape()
    for (const [x, y] of f.pts) vertex(x, y)
    endShape()
    f.life--
  }
  flashes = flashes.filter(f => f.life > 0)

  // 訪客標記
  if (visitor) {
    noFill()
    stroke(255, 220, 140, 180)
    strokeWeight(2)
    circle(visitor.x, visitor.y, 30 + motion)
  }

  noStroke()
  fill(200, 230, 255, 170)
  textSize(13)
  text(`${status}　｜　${motion > 14 ? '受驚了！' : visitor ? '好奇中' : '沒有訪客'}`, 16, height - 16)
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight)
}
