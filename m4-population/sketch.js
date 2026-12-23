// M4 族群：一群電磁氣母 Aeromedusa
// 三條群體規則（Boids）：靠近同伴、不要太擠、方向跟大家一致。
// 另外每隻有自己的「閃光節拍」，會被附近同伴帶著走，慢慢變成一起閃（同步閃爍）。
// 操作：點一下畫面新增一隻；按 空白鍵 暫停／繼續。

class Medusa {
  constructor(x, y) {
    this.pos = createVector(x, y)
    this.vel = p5.Vector.random2D().mult(random(0.4, 1))
    this.size = random(18, 34)
    this.phase = random(TWO_PI) // 閃光節拍：0～2π 轉一圈閃一次
    this.rate = random(0.02, 0.03)
  }

  // 找出視野內的鄰居
  neighbors(all, radius) {
    return all.filter(o => o !== this && this.pos.dist(o.pos) < radius)
  }

  update(all) {
    const near = this.neighbors(all, 110)
    const cohesion = createVector()
    const alignment = createVector()
    const separation = createVector()

    for (const o of near) {
      cohesion.add(o.pos)
      alignment.add(o.vel)
      const d = this.pos.dist(o.pos)
      if (d < 45) separation.add(p5.Vector.sub(this.pos, o.pos).div(max(d, 1)))
    }

    if (near.length > 0) {
      cohesion.div(near.length).sub(this.pos).setMag(0.02)
      alignment.div(near.length).setMag(0.03)
      separation.setMag(0.06)
      this.vel.add(cohesion).add(alignment).add(separation)

      // 同步：往鄰居的平均節拍靠近一點點
      let sum = 0
      for (const o of near) sum += sin(o.phase - this.phase)
      this.phase += (0.04 * sum) / near.length
    }

    // 緩慢漂浮的上下起伏，像在氣流裡
    this.vel.y += sin(frameCount * 0.01 + this.pos.x * 0.01) * 0.003
    this.vel.limit(1.3)
    this.pos.add(this.vel)
    this.phase += this.rate

    // 邊界：從另一邊繞回來
    if (this.pos.x < -40) this.pos.x = width + 40
    if (this.pos.x > width + 40) this.pos.x = -40
    if (this.pos.y < -40) this.pos.y = height + 40
    if (this.pos.y > height + 40) this.pos.y = -40
  }

  // 閃光亮度：節拍轉到接近 0 時亮，之後慢慢暗下去
  flash() {
    const t = (this.phase % TWO_PI) / TWO_PI
    return pow(1 - t, 4)
  }

  show() {
    const f = this.flash()
    const a = this.vel.heading() + HALF_PI
    push()
    translate(this.pos.x, this.pos.y)
    rotate(a)
    noStroke()
    // 光暈
    fill(120, 220, 255, 18 + 70 * f)
    circle(0, 0, this.size * (2.2 + 1.4 * f))
    // 半透明傘體
    fill(170, 235, 255, 70 + 120 * f)
    arc(0, 0, this.size, this.size, PI, TWO_PI)
    // 觸手（導電黏液細絲）
    stroke(150, 230, 255, 60 + 100 * f)
    strokeWeight(1)
    noFill()
    for (let i = -2; i <= 2; i++) {
      const x = (i * this.size) / 5
      const sway = sin(frameCount * 0.05 + i + this.phase) * 4
      bezier(x, 0, x + sway, this.size * 0.5, x - sway, this.size * 0.9, x + sway, this.size * 1.3)
    }
    pop()
  }
}

let swarm = []
let paused = false

function setup() {
  createCanvas(windowWidth, windowHeight)
  for (let i = 0; i < 40; i++) swarm.push(new Medusa(random(width), random(height)))
}

function draw() {
  background(5, 9, 20, 60) // 帶一點殘影
  if (!paused) for (const m of swarm) m.update(swarm)
  for (const m of swarm) m.show()

  // 同步程度：0 = 各閃各的，1 = 完全一起閃
  let cx = 0, cy = 0
  for (const m of swarm) { cx += cos(m.phase); cy += sin(m.phase) }
  const sync = dist(0, 0, cx, cy) / swarm.length
  noStroke()
  fill(200, 230, 255, 160)
  textSize(13)
  text(`數量 ${swarm.length}　同步度 ${nf(sync, 1, 2)}　（點一下新增一隻・空白鍵暫停）`, 16, height - 16)
}

function mousePressed() {
  swarm.push(new Medusa(mouseX, mouseY))
}

function keyPressed() {
  if (key === ' ') paused = !paused
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight)
}
