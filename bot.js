const http = require('http');
const bedrock = require('bedrock-protocol');

// 1. خادم HTTP بسيط لإبقاء السيرفر مستيقظاً على Render مع UptimeRobot
const PORT = process.env.PORT || 3000;
http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('AFK Bot is running!');
}).listen(PORT, () => {
  console.log(`🌐 خادم المراقبة يعمل على البورت ${PORT}`);
});

// 2. إعدادات السيرفر والحركة
const CONFIG = {
  host: 'Abdullahmohamed79.aternos.me',
  port: 12123,
  username: 'AFK_Bot',
  offline: true,       // اجعلها false إذا كان السيرفر يتطلب حساب Xbox أصلي
  version: '1.26.30',  // متوافق مع تحديث 26.33.1
  walkSpeed: 0.11,     // سرعة المشي للأمام لكل نبضة
  intervalMs: 100,     // إرسال نبضة الحركة كل 100 ملي ثانية (10 مرات/ثانية)
  jumpEveryTicks: 15,  // القفز كل 15 نبضة (~1.5 ثانية)
  jumpDurationTicks: 4 // مدة ضغطة القفز (~0.4 ثانية)
};

let walkInterval = null;
let reconnectTimeout = null;
let currentPos = { x: 0, y: 0, z: 0 };
let currentYaw = 0;
let currentPitch = 0;
let tickCounter = 0;

function startBot() {
  if (reconnectTimeout) {
    clearTimeout(reconnectTimeout);
    reconnectTimeout = null;
  }

  console.log('🔄 جاري الاتصال بالسيرفر...');

  const client = bedrock.createClient({
    host: CONFIG.host,
    port: CONFIG.port,
    username: CONFIG.username,
    offline: CONFIG.offline,
    version: CONFIG.version,
    skipPing: true
  });

  // تحديث موقع البوت واتجاهه الفعلي من السيرفر
  client.on('move_player', (packet) => {
    if (packet.runtime_entity_id === client.entityId && packet.position) {
      currentPos = {
        x: packet.position.x,
        y: packet.position.y,
        z: packet.position.z
      };
      currentYaw = packet.yaw ?? currentYaw;
      currentPitch = packet.pitch ?? currentPitch;
    }
  });

  client.on('spawn', () => {
    console.log('✅ البوت دخل السيرفر وبدأ المشي والقفز للأمام باستمرار!');
    tickCounter = 0;

    if (walkInterval) clearInterval(walkInterval);

    walkInterval = setInterval(() => {
      try {
        if (!client.entityId) return;

        tickCounter++;

        // حساب حالة القفز الدوري
        const cycleTick = tickCounter % CONFIG.jumpEveryTicks;
        const isJumping = cycleTick > 0 && cycleTick <= CONFIG.jumpDurationTicks;
        const jumpDown = cycleTick === 1;

        // حساب الإزاحة للأمام بناءً على اتجاه النظر (yaw)
        const yawRad = (currentYaw * Math.PI) / 180;
        const stepX = -Math.sin(yawRad) * CONFIG.walkSpeed;
        const stepZ = Math.cos(yawRad) * CONFIG.walkSpeed;
        const stepY = isJumping ? 0.18 : 0;

        currentPos.x += stepX;
        currentPos.z += stepZ;
        if (isJumping) {
          currentPos.y += stepY;
        }

        client.queue('player_auth_input', {
          pitch: currentPitch,
          yaw: currentYaw,
          position: {
            x: currentPos.x,
            y: currentPos.y,
            z: currentPos.z
          },
          move_vector: {
            x: 0,
            z: 1 // مشي للأمام باستمرار
          },
          head_yaw: currentYaw,
          input_data: {
            ascend: isJumping,
            descend: false,
            north_jump: false,
            jump_down: jumpDown,
            sprint_down: false,
            change_height: false,
            jumping: isJumping,
            auto_jumping_in_water: false,
            sneaking: false,
            sneak_down: false,
            up: true,
            down: false,
            left: false,
            right: false,
            up_left: false,
            up_right: false,
            want_up: true,
            want_down: false,
            want_left: false,
            want_right: false,
            sprint: false,
            sprinting: false,
            ducked: false,
            font_enhanced_event_handling: false,
            crawling: false,
            new_jumping_system: false,
            auto_jump: false
          },
          input_mode: 'keyboard_and_mouse',
          play_mode: 'screen',
          interaction_model: 'touch',
          interact_rotation: { x: 0, y: 0 },
          tick: BigInt(tickCounter),
          delta: { x: stepX, y: stepY, z: stepZ },
          analogue_move_vector: { x: 0, y: 1 }
        });

        // تلويح باليد كل 5 ثوانٍ كإشارة نشاط إضافية
        if (tickCounter % 50 === 0) {
          client.queue('animate', {
            action_id: 1,
            runtime_entity_id: client.entityId
          });
        }
      } catch (e) {
        // تجاهل الأخطاء المؤقتة أثناء المزامنة
      }
    }, CONFIG.intervalMs);
  });

  client.on('disconnect', (packet) => {
    console.log('❌ تم فصل البوت. السبب:', packet.reason);
    cleanupAndReconnect();
  });

  client.on('kick', (packet) => {
    console.log('🚫 تم طرد البوت:', packet.message);
    cleanupAndReconnect();
  });

  client.on('error', (err) => {
    console.error('⚠️ خطأ في الاتصال:', err.message);
    cleanupAndReconnect();
  });
}

function cleanupAndReconnect() {
  if (walkInterval) {
    clearInterval(walkInterval);
    walkInterval = null;
  }
  if (!reconnectTimeout) {
    console.log('⏳ إعادة محاولة الاتصال خلال 15 ثانية...');
    reconnectTimeout = setTimeout(startBot, 15000);
  }
}

startBot();
