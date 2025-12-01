// 游戏配置
const CANVAS_WIDTH = 1200;
const CANVAS_HEIGHT = 800;
const FPS = 60;

// 游戏状态
let gameState = {
    running: false,
    paused: false,
    pauseMenu: false, // 是否显示暂停菜单
    score: 0,
    wave: 1,
    level: 1,
    experience: 0,
    experienceToNextLevel: 100,
    kills: 0,
    damageDealt: 0,
    survivalTime: 0,
    currentBackground: null // 当前背景名称
};

// 画布设置
let canvas, ctx;

function initializeCanvas() {
    canvas = document.getElementById('gameCanvas');
    if (!canvas) {
        console.error('Canvas element not found!');
        return false;
    }
    canvas.width = CANVAS_WIDTH;
    canvas.height = CANVAS_HEIGHT;
    ctx = canvas.getContext('2d');
    if (!ctx) {
        console.error('Could not get canvas context!');
        return false;
    }
    return true;
}

// 输入状态
const keys = {};

// 游戏对象数组
let bullets = [];
let enemies = [];
let particles = [];
let powerUps = [];

// 背景星星
let stars = [];
for (let i = 0; i < 150; i++) {
    stars.push({
        x: Math.random() * CANVAS_WIDTH,
        y: Math.random() * CANVAS_HEIGHT,
        size: Math.random() * 2,
        twinkle: Math.random() * Math.PI * 2
    });
}

// 玩家对象
class Player {
    constructor() {
        this.x = CANVAS_WIDTH / 2;
        this.y = CANVAS_HEIGHT / 2;
        this.radius = 25;
        this.speed = 2;
        this.maxHealth = 100;
        this.health = 100;
        this.damage = 10;
        this.fireRate = 500; // 射击间隔(毫秒)
        this.lastShot = 0;
        this.weapons = ['pistol'];
        this.color = '#FFD700';
        this.invulnerable = false;
        this.invulnerableTime = 0;
        
        // 动画相关属性
        this.animationFrame = 0;
        this.animationTimer = 0;
        this.animationSpeed = 8; // 每8帧更换一次动画
        this.isMoving = false;
        this.lastX = this.x;
        this.lastY = this.y;
        
        // 临时效果管理
        this.temporaryEffects = [];
    }

    update() {
        // 记录上一帧位置
        this.lastX = this.x;
        this.lastY = this.y;
        
        // 移动
        if (keys['w'] || keys['ArrowUp']) this.y -= this.speed;
        if (keys['s'] || keys['ArrowDown']) this.y += this.speed;
        if (keys['a'] || keys['ArrowLeft']) this.x -= this.speed;
        if (keys['d'] || keys['ArrowRight']) this.x += this.speed;

        // 边界检查
        this.x = Math.max(this.radius, Math.min(CANVAS_WIDTH - this.radius, this.x));
        this.y = Math.max(this.radius, Math.min(CANVAS_HEIGHT - this.radius, this.y));

        // 检查是否在移动
        this.isMoving = (this.x !== this.lastX || this.y !== this.lastY);
        
        // 更新动画帧
        if (this.isMoving) {
            this.animationTimer++;
            if (this.animationTimer >= this.animationSpeed) {
                this.animationTimer = 0;
                this.animationFrame = (this.animationFrame + 1) % 4; // 4帧循环
            }
        } else {
            this.animationFrame = 0; // 静止时使用第0帧
            this.animationTimer = 0;
        }

        // 更新无敌时间
        if (this.invulnerable) {
            this.invulnerableTime--;
            if (this.invulnerableTime <= 0) {
                this.invulnerable = false;
            }
        }
        
        // 更新临时效果
        this.updateTemporaryEffects();

        // 自动射击 - 修复时间流速问题
        const now = Date.now();
        if (now - this.lastShot >= this.fireRate) {
            this.shoot();
            this.lastShot = now;
            // 添加调试信息
            if (Math.random() < 0.01) { // 1%概率输出，避免刷屏
                console.log(`射击 - fireRate: ${this.fireRate}ms, 当前时间: ${now}, 上次射击: ${this.lastShot}`);
            }
        }
    }

    shoot() {
        if (enemies.length === 0) return;
        
        let nearestEnemy = enemies[0];
        let minDistance = this.getDistance(nearestEnemy);
        
        for (let enemy of enemies) {
            const distance = this.getDistance(enemy);
            if (distance < minDistance) {
                minDistance = distance;
                nearestEnemy = enemy;
            }
        }

        const angle = Math.atan2(
            nearestEnemy.y - this.y,
            nearestEnemy.x - this.x
        );

        bullets.push(new Bullet(this.x, this.y, angle, this.damage));
        
        if (this.weapons.includes('dual')) {
            bullets.push(new Bullet(this.x, this.y, angle + 0.2, this.damage));
        }
        
        if (this.weapons.includes('triple')) {
            bullets.push(new Bullet(this.x, this.y, angle - 0.1, this.damage));
            bullets.push(new Bullet(this.x, this.y, angle, this.damage));
            bullets.push(new Bullet(this.x, this.y, angle + 0.1, this.damage));
        }
    }

    getDistance(target) {
        if (!target) return Infinity;
        const dx = target.x - this.x;
        const dy = target.y - this.y;
        return Math.sqrt(dx * dx + dy * dy);
    }

    takeDamage(damage) {
        if (this.invulnerable) return;
        
        this.health -= damage;
        this.invulnerable = true;
        this.invulnerableTime = 60; // 1秒无敌时间
        
        createParticles(this.x, this.y, '#FF0000', 10);
        soundSystem.playSound('hit');
        
        if (this.health <= 0) {
            gameOver();
        }
    }

    heal(amount) {
        this.health = Math.min(this.maxHealth, this.health + amount);
        createParticles(this.x, this.y, '#00FF00', 8);
        soundSystem.playSound('pickup');
    }
    
    // 添加临时效果
    addTemporaryEffect(type, value, duration) {
        // 检查是否已有相同类型的临时效果
        const existingEffect = this.temporaryEffects.find(effect => effect.type === type);
        
        if (existingEffect) {
            // 如果已有相同类型效果，刷新持续时间
            existingEffect.duration = duration;
            existingEffect.maxDuration = duration;
        } else {
            // 保存正确的原始值
            let originalValue;
            switch(type) {
                case 'damage':
                    originalValue = this.damage;
                    break;
                case 'speed':
                    originalValue = this.speed;
                    break;
                case 'firerate':
                    originalValue = this.fireRate;
                    break;
                default:
                    originalValue = this[type];
            }
            
            this.temporaryEffects.push({
                type: type,
                value: value,
                duration: duration, // 持续时间（帧）
                maxDuration: duration,
                originalValue: originalValue
            });
            
            // 立即应用效果
            this.applyTemporaryEffect(type, value);
        }
    }
    
    // 应用临时效果
    applyTemporaryEffect(type, value) {
        switch(type) {
            case 'damage':
                this.damage += value;
                break;
            case 'speed':
                this.speed += value;
                break;
            case 'firerate':
                this.fireRate = Math.max(50, this.fireRate - value); // 射速提升
                break;
        }
    }
    
    // 移除临时效果
    removeTemporaryEffect(effect) {
        // 恢复原始值
        switch(effect.type) {
            case 'damage':
                this.damage = effect.originalValue;
                break;
            case 'speed':
                this.speed = effect.originalValue;
                break;
            case 'firerate':
                this.fireRate = effect.originalValue;
                break;
        }
    }
    
    // 更新临时效果
    updateTemporaryEffects() {
        for (let i = this.temporaryEffects.length - 1; i >= 0; i--) {
            const effect = this.temporaryEffects[i];
            effect.duration--;
            
            // 创建效果剩余时间提示（每60帧显示一次）
            if (effect.duration % 60 === 0 && effect.duration > 0) {
                const seconds = Math.ceil(effect.duration / 60);
                createParticles(this.x, this.y - 30, this.getEffectColor(effect.type), 2);
            }
            
            // 效果结束
            if (effect.duration <= 0) {
                this.removeTemporaryEffect(effect);
                this.temporaryEffects.splice(i, 1);
                createParticles(this.x, this.y, '#FFFF00', 3); // 效果结束提示
            }
        }
    }
    
    // 获取效果颜色
    getEffectColor(type) {
        switch(type) {
            case 'damage': return '#FF0000';
            case 'speed': return '#00FFFF';
            case 'firerate': return '#FF00FF';
            default: return '#FFFFFF';
        }
    }
    
    // 绘制临时效果状态
    drawTemporaryEffects() {
        if (this.temporaryEffects.length === 0) return;
        
        const barWidth = 60;
        const barHeight = 4;
        let yOffset = this.radius + 25;
        
        this.temporaryEffects.forEach((effect, index) => {
            const y = this.y + yOffset + (index * 8);
            const percentage = effect.duration / effect.maxDuration;
            
            // 背景条
            ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
            ctx.fillRect(this.x - barWidth/2, y, barWidth, barHeight);
            
            // 效果条
            ctx.fillStyle = this.getEffectColor(effect.type);
            ctx.fillRect(this.x - barWidth/2, y, barWidth * percentage, barHeight);
            
            // 效果图标（简化文字提示）
            ctx.fillStyle = '#FFFFFF';
            ctx.font = '10px Arial';
            ctx.textAlign = 'center';
            
            let effectName = '';
            switch(effect.type) {
                case 'damage': effectName = '攻击↑'; break;
                case 'speed': effectName = '速度↑'; break;
                case 'firerate': effectName = '射速↑'; break;
            }
            
            if (effectName) {
                const remainingSeconds = Math.ceil(effect.duration / 60);
                ctx.fillText(`${effectName} ${remainingSeconds}s`, this.x, y - 2);
            }
        });
        
        ctx.textAlign = 'left'; // 恢复对齐方式
    }

    draw() {
        ctx.save();
        
        // 无敌闪烁效果
        if (this.invulnerable && Math.floor(this.invulnerableTime / 5) % 2 === 0) {
            ctx.globalAlpha = 0.5;
        }
        
        // 检查图片加载状态
        if (imageLoader) {
            // 直接检查图片，不依赖hasPlayerImage的逻辑
            const idleImage = imageLoader.getImage('player_idle');
            const spritesheetImage = imageLoader.getImage('player_spritesheet');
            
            let drawn = false;
            
            // 优先尝试精灵图动画
            if (spritesheetImage && spritesheetImage.width > 0) {
                drawn = imageLoader.drawSpriteFrame(
                    ctx, 'player_spritesheet', this.animationFrame, 50, 50, this.x, this.y, 1
                );
            }
            
            // 如果精灵图不可用，尝试静止图像
            if (!drawn && idleImage && idleImage.width > 0) {
                drawn = imageLoader.drawPixelImage(
                    ctx, 'player_idle', this.x, this.y, 50, 50, 1
                );
            }
            
            // 如果绘制成功，使用自定义图像；否则使用默认绘制
            if (!drawn) {
                // 使用默认绘制
                this.drawDefault();
            }
        } else {
            // imageLoader不存在
            this.drawDefault();
        }
        
        // 始终绘制血条
        this.drawHealthBar();
        
        // 绘制临时效果状态
        this.drawTemporaryEffects();
        
        ctx.restore();
    }
    
    // 血条绘制方法
    drawHealthBar() {
        const barWidth = this.radius * 2;
        const barHeight = 6;
        
        // 如果有护盾，先绘制护盾条（在血条上方）
        if (this.shield && this.shield > 0) {
            const shieldY = this.y - this.radius - 22; // 护盾条在血条上方
            const shieldPercentage = this.shield / this.maxShield; // 实际护盾百分比
            
            // 护盾背景
            ctx.fillStyle = 'rgba(100, 100, 100, 0.5)';
            ctx.fillRect(this.x - barWidth/2, shieldY, barWidth, barHeight);
            
            // 护盾填充（白色）
            ctx.fillStyle = '#FFFFFF';
            const shieldFillWidth = Math.floor(barWidth * shieldPercentage);
            if (shieldFillWidth > 0) {
                ctx.fillRect(this.x - barWidth/2, shieldY, shieldFillWidth, barHeight);
            }
            
            // 血条位置需要向下调整
            const healthY = this.y - this.radius - 14;
            
            if (this.health < this.maxHealth) {
                const healthPercentage = this.health / this.maxHealth;
                
                // 血条背景
                ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
                ctx.fillRect(this.x - barWidth/2, healthY, barWidth, barHeight);
                
                // 血条填充
                ctx.fillStyle = '#FF0000';
                const fillWidth = Math.floor(barWidth * healthPercentage);
                if (fillWidth > 0) {
                    ctx.fillRect(this.x - barWidth/2, healthY, fillWidth, barHeight);
                }
            }
        } else {
            // 没有护盾，正常绘制血条
            if (this.health < this.maxHealth) {
                const healthPercentage = this.health / this.maxHealth;
                
                // 血条背景
                ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
                ctx.fillRect(this.x - barWidth/2, this.y - this.radius - 14, barWidth, barHeight);
                
                // 血条填充
                ctx.fillStyle = '#FF0000';
                const fillWidth = Math.floor(barWidth * healthPercentage);
                if (fillWidth > 0) {
                    ctx.fillRect(this.x - barWidth/2, this.y - this.radius - 14, fillWidth, barHeight);
                }
            }
        }
    }
    
    // 默认绘制方法（保留原有代码）
    drawDefault() {
        // 关闭抗锯齿以获得像素风格
        ctx.imageSmoothingEnabled = false;
        
        // 优化：增大像素块提高性能
        const pixelSize = 4;
        
        // 绘制像素风格的身体（方形）
        const bodySize = this.radius * 2;
        const startX = this.x - bodySize / 2;
        const startY = this.y - bodySize / 2;
        
        // 优化：用渐变填充代替大量小像素块
        const gradient = ctx.createLinearGradient(startX, startY, startX + bodySize, startY + bodySize);
        gradient.addColorStop(0, '#FFE4B5');
        gradient.addColorStop(0.5, '#FFD700');
        gradient.addColorStop(1, '#FFA500');
        
        ctx.fillStyle = gradient;
        ctx.fillRect(startX, startY, bodySize, bodySize);
        
        // 简化像素化边缘效果
        ctx.fillStyle = '#FFA500';
        const borderThickness = 2;
        // 绘制四个边
        for (let i = 0; i < bodySize; i += pixelSize) {
            if (i < bodySize - borderThickness) {
                ctx.fillRect(startX, startY + i, borderThickness, borderThickness); // 左边
                ctx.fillRect(startX + bodySize - borderThickness, startY + i, borderThickness, borderThickness); // 右边
            }
            if (i < bodySize - borderThickness) {
                ctx.fillRect(startX + i, startY, borderThickness, borderThickness); // 上边
                ctx.fillRect(startX + i, startY + bodySize - borderThickness, borderThickness, borderThickness); // 下边
            }
        }
        
        // 优化眼睛绘制 - 直接画小矩形
        ctx.fillStyle = '#000000';
        const eyeSize = 6;
        
        // 左眼
        const leftEyeX = this.x - 8;
        const leftEyeY = this.y - 6;
        ctx.fillRect(leftEyeX, leftEyeY, eyeSize, eyeSize);
        
        // 右眼
        const rightEyeX = this.x + 2;
        const rightEyeY = this.y - 6;
        ctx.fillRect(rightEyeX, rightEyeY, eyeSize, eyeSize);
        
        // 眼睛高光
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(leftEyeX + 1, leftEyeY + 1, 2, 2);
        ctx.fillRect(rightEyeX + 1, rightEyeY + 1, 2, 2);
    }
    
    // 绘制血条
    drawHealthBar() {
        // 优化血条绘制 - 直接画大矩形
        const barWidth = 50;
        const barHeight = 8;
        const healthPercentage = this.health / this.maxHealth;
        
        // 血条背景
        ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
        ctx.fillRect(this.x - barWidth/2, this.y - this.radius - 22, barWidth, barHeight);
        
        // 血条填充
        const healthColor = healthPercentage > 0.5 ? '#00FF00' : 
                           healthPercentage > 0.25 ? '#FFFF00' : '#FF0000';
        ctx.fillStyle = healthColor;
        const fillWidth = Math.floor(barWidth * healthPercentage);
        if (fillWidth > 0) {
            ctx.fillRect(this.x - barWidth/2, this.y - this.radius - 22, fillWidth, barHeight);
        }
    }
}

// 子弹类
class Bullet {
    constructor(x, y, angle, damage) {
        this.x = x;
        this.y = y;
        this.angle = angle;
        this.speed = 12;
        this.damage = damage;
        this.radius = 5;
        this.color = '#FFFF00';
        this.trail = [];
    }

    update() {
        // 添加拖尾
        this.trail.push({ x: this.x, y: this.y });
        if (this.trail.length > 5) {
            this.trail.shift();
        }
        
        this.x += Math.cos(this.angle) * this.speed;
        this.y += Math.sin(this.angle) * this.speed;
    }

    draw() {
        // 绘制拖尾
        this.trail.forEach((point, index) => {
            ctx.fillStyle = `rgba(255, 255, 0, ${index * 0.2})`;
            ctx.beginPath();
            ctx.arc(point.x, point.y, this.radius * (index / 5), 0, Math.PI * 2);
            ctx.fill();
        });
        
        // 绘制子弹
        const gradient = ctx.createRadialGradient(this.x, this.y, 0, this.x, this.y, this.radius);
        gradient.addColorStop(0, '#FFFFFF');
        gradient.addColorStop(0.5, this.color);
        gradient.addColorStop(1, '#FFA500');
        
        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.fill();
    }

    isOutOfBounds() {
        return this.x < -100 || this.x > CANVAS_WIDTH + 100 || 
               this.y < -100 || this.y > CANVAS_HEIGHT + 100;
    }
}

// 敌人类
class Enemy {
    constructor(x, y, type = 'normal') {
        this.x = x;
        this.y = y;
        this.type = type;
        this.setupByType();
    }

    setupByType() {
        switch(this.type) {
            case 'normal':
                this.radius = 18;
                this.speed = 0.6;
                this.health = 25;
                this.maxHealth = 25;
                this.damage = 5;
                this.color = '#FF6B6B';
                this.experience = 10;
                this.score = 10;
                break;
            case 'fast':
                this.radius = 14;
                this.speed = 0.8;
                this.health = 20;
                this.maxHealth = 20;
                this.damage = 4;
                this.color = '#FF9FF3';
                this.experience = 15;
                this.score = 15;
                break;
            case 'tank':
                this.radius = 28;
                this.speed = 0.45;
                this.health = 80;
                this.maxHealth = 80;
                this.damage = 8;
                this.color = '#8B4513';
                this.experience = 30;
                this.score = 30;
                break;
            case 'sniper':
                this.radius = 16;
                this.speed = 0.5;
                this.health = 30;
                this.maxHealth = 30;
                this.damage = 12;
                this.color = '#9370DB';
                this.experience = 20;
                this.score = 25;
                break;
            case 'swarm':
                this.radius = 12;
                this.speed = 0.9;
                this.health = 15;
                this.maxHealth = 15;
                this.damage = 3;
                this.color = '#FFB347';
                this.experience = 12;
                this.score = 12;
                break;
            case 'armor':
                this.radius = 22;
                this.speed = 0.55;
                this.health = 60;
                this.maxHealth = 60;
                this.shield = 30; // 护盾值
                this.maxShield = 30;
                this.damage = 6;
                this.color = '#708090';
                this.resistance = 0.3; // 30%伤害减免
                this.experience = 35;
                this.score = 35;
                break;
            case 'healer':
                this.radius = 20;
                this.speed = 0.65;
                this.health = 40;
                this.maxHealth = 40;
                this.damage = 3;
                this.color = '#00FA9A';
                this.healRate = 0.05; // 每帧恢复0.05%血量，即每秒约0.3%(减半)
                this.experience = 25;
                this.score = 20;
                break;
            case 'boss':
                this.radius = 40;
                this.speed = 0.3;
                this.health = 300;
                this.maxHealth = 300;
                this.damage = 15;
                this.color = '#8B0000';
                this.experience = 100;
                this.score = 100;
                break;
            case 'elite':
                this.radius = 24;
                this.speed = 0.8;
                this.health = 100;
                this.maxHealth = 100;
                this.damage = 10;
                this.color = '#FFD700';
                this.experience = 50;
                this.score = 60;
                break;
            case 'ghost':
                this.radius = 15;
                this.speed = 0.85;
                this.health = 35;
                this.maxHealth = 35;
                this.damage = 7;
                this.color = '#E6E6FA';
                this.opacity = 0.6; // 半透明
                this.experience = 28;
                this.score = 30;
                break;
        }
    }

    update() {
        if (!player) return;
        const angle = Math.atan2(player.y - this.y, player.x - this.x);
        this.x += Math.cos(angle) * this.speed;
        this.y += Math.sin(angle) * this.speed;
        
        // 治疗者敌人回血
        if (this.healRate && this.health < this.maxHealth) {
            this.health = Math.min(this.maxHealth, this.health + this.maxHealth * this.healRate / 60);
            if (Math.random() < 0.1) { // 10%概率显示治疗效果
                createParticles(this.x, this.y, '#00FF00', 2);
            }
        }
    }

    takeDamage(damage) {
        let actualDamage = damage;
        
        // 护盾优先承受伤害
        if (this.shield && this.shield > 0) {
            const shieldDamage = Math.min(this.shield, actualDamage);
            this.shield -= shieldDamage;
            actualDamage -= shieldDamage;
            createParticles(this.x, this.y, '#FFFFFF', 2); // 显示护盾效果
            
            if (actualDamage <= 0) return; // 护盾完全吸收了伤害
        }
        
        // 护甲减免（对剩余伤害）
        if (this.resistance && actualDamage > 0) {
            actualDamage *= (1 - this.resistance);
            createParticles(this.x, this.y, '#C0C0C0', 3); // 显示护甲效果
        }
        
        this.health -= actualDamage;
        gameState.damageDealt += actualDamage;
        createParticles(this.x, this.y, this.color, 5);
        
        if (this.health <= 0) {
            gameState.score += this.score;
            gameState.kills++;
            gameState.experience += this.experience;
            createParticles(this.x, this.y, '#00FF00', 12);
            
            // 概率掉落道具
            const dropRate = this.type === 'elite' ? 0.3 : 0.1;
            if (Math.random() < dropRate) {
                powerUps.push(new PowerUp(this.x, this.y));
            }
            
            soundSystem.playSound('hit');
            return true;
        }
        return false;
    }

    draw() {
        ctx.save();
        
        // 处理半透明效果
        if (this.opacity !== undefined) {
            ctx.globalAlpha = this.opacity;
        }
        
        // 尝试绘制自定义像素图像
        const imageName = `enemy_${this.type}`;
        if (imageLoader && imageLoader.getImage(imageName)) {
            // 获取敌人类型对应的尺寸
            const sizes = {
                'normal': [36, 36],
                'fast': [28, 28],
                'tank': [56, 56],
                'sniper': [32, 32],
                'swarm': [24, 24],
                'armor': [44, 44],
                'healer': [40, 40],
                'boss': [80, 80],
                'elite': [48, 48],
                'ghost': [30, 30]
            };
            
            const [width, height] = sizes[this.type] || [36, 36];
            const success = imageLoader.drawPixelImage(
                ctx, imageName, this.x, this.y, width, height, 1
            );
            
            if (!success) {
                // 图像加载失败，使用默认绘制
                this.drawDefault();
            }
        } else {
            // 没有自定义图像，使用默认绘制
            this.drawDefault();
        }
        
        // 特殊敌人标识
        this.drawSpecialEffects();
        
        // 绘制血条
        this.drawHealthBar();
        
        ctx.restore();
    }
    
    // 血条绘制方法
    drawHealthBar() {
        const barWidth = this.radius * 2;
        const barHeight = 6;
        
        // 如果有护盾，先绘制护盾条（在血条上方）
        if (this.shield && this.shield > 0) {
            const shieldY = this.y - this.radius - 22; // 护盾条在血条上方
            const shieldPercentage = this.shield / this.maxShield; // 实际护盾百分比
            
            // 护盾背景
            ctx.fillStyle = 'rgba(100, 100, 100, 0.5)';
            ctx.fillRect(this.x - barWidth/2, shieldY, barWidth, barHeight);
            
            // 护盾填充（白色）
            ctx.fillStyle = '#FFFFFF';
            const shieldFillWidth = Math.floor(barWidth * shieldPercentage);
            if (shieldFillWidth > 0) {
                ctx.fillRect(this.x - barWidth/2, shieldY, shieldFillWidth, barHeight);
            }
            
            // 血条位置需要向下调整
            const healthY = this.y - this.radius - 14;
            
            if (this.health < this.maxHealth) {
                const healthPercentage = this.health / this.maxHealth;
                
                // 血条背景
                ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
                ctx.fillRect(this.x - barWidth/2, healthY, barWidth, barHeight);
                
                // 血条填充
                ctx.fillStyle = '#FF0000';
                const fillWidth = Math.floor(barWidth * healthPercentage);
                if (fillWidth > 0) {
                    ctx.fillRect(this.x - barWidth/2, healthY, fillWidth, barHeight);
                }
            }
        } else {
            // 没有护盾，正常绘制血条
            if (this.health < this.maxHealth) {
                const healthPercentage = this.health / this.maxHealth;
                
                // 血条背景
                ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
                ctx.fillRect(this.x - barWidth/2, this.y - this.radius - 14, barWidth, barHeight);
                
                // 血条填充
                ctx.fillStyle = '#FF0000';
                const fillWidth = Math.floor(barWidth * healthPercentage);
                if (fillWidth > 0) {
                    ctx.fillRect(this.x - barWidth/2, this.y - this.radius - 14, fillWidth, barHeight);
                }
            }
        }
    }
    
    // 默认绘制方法
    drawDefault() {
        // 关闭抗锯齿以获得像素风格
        ctx.imageSmoothingEnabled = false;
        
        // 像素大小
        const pixelSize = 4; // 增大提高性能
        
        // 绘制像素化的敌人身体（方形）
        const bodySize = this.radius * 2;
        const startX = this.x - bodySize / 2;
        const startY = this.y - bodySize / 2;
        
        // 计算深色
        const darkColor = this.darkenColor(this.color);
        
        // 优化：用渐变代替像素循环
        const gradient = ctx.createRadialGradient(
            this.x, this.y, 0, 
            this.x, this.y, this.radius
        );
        gradient.addColorStop(0, this.color);
        gradient.addColorStop(1, darkColor);
        
        ctx.fillStyle = gradient;
        // 绘制简化的方形身体
        ctx.fillRect(startX, startY, bodySize, bodySize);
        
        // 添加像素化边缘
        ctx.fillStyle = darkColor;
        const borderThickness = 2;
        for (let i = 0; i < bodySize; i += pixelSize) {
            if (i < bodySize - borderThickness) {
                ctx.fillRect(startX, startY + i, borderThickness, borderThickness);
                ctx.fillRect(startX + bodySize - borderThickness, startY + i, borderThickness, borderThickness);
            }
            if (i < bodySize - borderThickness) {
                ctx.fillRect(startX + i, startY, borderThickness, borderThickness);
                ctx.fillRect(startX + i, startY + bodySize - borderThickness, borderThickness, borderThickness);
            }
        }
        
        // 绘制像素风格的愤怒眼睛
        ctx.fillStyle = '#FFFFFF';
        const eyeSize = 6; // 3x3像素的眼睛
        
        // 左眼
        const leftEyeX = this.x - 8;
        const leftEyeY = this.y - 6;
        for (let px = 0; px < eyeSize; px += 2) {
            for (let py = 0; py < eyeSize; py += 2) {
                ctx.fillRect(leftEyeX + px, leftEyeY + py, 2, 2);
            }
        }
        
        // 右眼
        const rightEyeX = this.x + 2;
        const rightEyeY = this.y - 6;
        for (let px = 0; px < eyeSize; px += 2) {
            for (let py = 0; py < eyeSize; py += 2) {
                ctx.fillRect(rightEyeX + px, rightEyeY + py, 2, 2);
            }
        }
        
        // 像素化瞳孔
        ctx.fillStyle = '#000000';
        ctx.fillRect(leftEyeX + 2, leftEyeY + 2, 2, 2);
        ctx.fillRect(rightEyeX + 2, rightEyeY + 2, 2, 2);
    }
    
    drawSpecialEffects() {
        // 关闭抗锯齿以获得像素风格
        ctx.imageSmoothingEnabled = false;
        const pixelSize = 2;
        
        switch(this.type) {
            case 'healer':
                // 绘制像素化治疗光环
                ctx.fillStyle = 'rgba(0, 255, 0, 0.3)';
                const ringRadius = this.radius + 8;
                const ringWidth = 4;
                
                // 绘制像素化的圆环
                for (let angle = 0; angle < 360; angle += 15) {
                    const x = this.x + Math.cos(angle * Math.PI / 180) * ringRadius;
                    const y = this.y + Math.sin(angle * Math.PI / 180) * ringRadius;
                    
                    // 绘制环形像素块
                    for (let i = -ringWidth; i <= ringWidth; i += pixelSize) {
                        const innerX = this.x + Math.cos(angle * Math.PI / 180) * (ringRadius + i);
                        const innerY = this.y + Math.sin(angle * Math.PI / 180) * (ringRadius + i);
                        ctx.fillRect(innerX, innerY, pixelSize, pixelSize);
                    }
                }
                break;
                
            case 'sniper':
                // 绘制像素化瞄准线
                if (player && Math.random() < 0.1) {
                    ctx.fillStyle = 'rgba(147, 112, 219, 0.2)';
                    
                    // 计算从敌人到玩家的方向
                    const dx = player.x - this.x;
                    const dy = player.y - this.y;
                    const distance = Math.sqrt(dx * dx + dy * dy);
                    const steps = Math.floor(distance / 4);
                    
                    // 绘制虚线效果
                    for (let i = 0; i < steps; i++) {
                        if (i % 2 === 0) { // 每隔一段绘制
                            const t = i / steps;
                            const x = this.x + dx * t;
                            const y = this.y + dy * t;
                            
                            // 绘制2x2像素块作为线段
                            for (let px = 0; px < 4; px += pixelSize) {
                                for (let py = 0; py < 4; py += pixelSize) {
                                    ctx.fillRect(x + px, y + py, pixelSize, pixelSize);
                                }
                            }
                        }
                    }
                }
                break;
                
            case 'armor':
                // 绘制像素化护甲效果
                if (this.shield && this.shield > 0) {
                    const shieldAlpha = 0.3 + (this.shield / this.maxShield) * 0.4; // 护盾越厚效果越明显
                    ctx.fillStyle = `rgba(192, 192, 192, ${shieldAlpha})`;
                    
                    // 绘制像素化的护甲环
                    for (let angle = 0; angle < 360; angle += 20) {
                        const x = this.x + Math.cos(angle * Math.PI / 180) * this.radius;
                        const y = this.y + Math.sin(angle * Math.PI / 180) * this.radius;
                        
                        // 绘制3像素厚的护甲
                        for (let r = -3; r <= 3; r += pixelSize) {
                            const armorX = this.x + Math.cos(angle * Math.PI / 180) * (this.radius + r);
                            const armorY = this.y + Math.sin(angle * Math.PI / 180) * (this.radius + r);
                            ctx.fillRect(armorX, armorY, pixelSize, pixelSize);
                        }
                    }
                }
                break;
                
            case 'elite':
                // 绘制像素化精英光环
                const time = Date.now() / 1000;
                const alpha = 0.3 + Math.sin(time * 3) * 0.2;
                ctx.fillStyle = `rgba(255, 215, 0, ${alpha})`;
                
                // 绘制闪烁的像素环
                const eliteRadius = this.radius + 5;
                for (let angle = 0; angle < 360; angle += 25) {
                    const x = this.x + Math.cos(angle * Math.PI / 180) * eliteRadius;
                    const y = this.y + Math.sin(angle * Math.PI / 180) * eliteRadius;
                    
                    // 绘制较大的像素块
                    for (let px = 0; px < 6; px += pixelSize) {
                        for (let py = 0; py < 6; py += pixelSize) {
                            ctx.fillRect(x + px, y + py, pixelSize, pixelSize);
                        }
                    }
                }
                break;
                
            case 'ghost':
                // 绘制像素化幻影效果
                for (let i = 1; i <= 2; i++) {
                    ctx.globalAlpha = this.opacity * (0.3 / i);
                    ctx.fillStyle = this.color;
                    
                    const ghostX = this.x - Math.cos(Date.now() / 1000 + i) * 10;
                    const ghostY = this.y - Math.sin(Date.now() / 1000 + i) * 5;
                    const ghostRadius = this.radius * 0.8;
                    
                    // 绘制像素化的幻影圆形
                    for (let px = -ghostRadius; px <= ghostRadius; px += pixelSize) {
                        for (let py = -ghostRadius; py <= ghostRadius; py += pixelSize) {
                            if (px * px + py * py <= ghostRadius * ghostRadius) {
                                ctx.fillRect(ghostX + px, ghostY + py, pixelSize, pixelSize);
                            }
                        }
                    }
                }
                break;
        }
    }
    
    darkenColor(color) {
        // 简单的颜色变暗
        return color.replace('#', '#33').substring(0, 7);
    }
}

// 道具类
class PowerUp {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.radius = 12;
        this.type = this.getRandomType();
        this.lifetime = 600; // 增加到600帧（约10秒）
        this.bobOffset = Math.random() * Math.PI * 2;
    }

    getRandomType() {
        const types = ['health', 'damage', 'speed', 'firerate'];
        return types[Math.floor(Math.random() * types.length)];
    }

    update() {
        this.lifetime--;
        
        // 自动拾取
        if (this.getDistance(player) < 30) {
            this.collect();
            return false;
        }
        
        return this.lifetime > 0;
    }

    collect() {
        if (!player) return;
        
        switch(this.type) {
            case 'health':
                player.heal(20); // 治疗效果保持永久
                break;
            case 'damage':
                // 临时增加伤害（7秒 = 420帧，按60FPS计算）
                player.addTemporaryEffect('damage', 5, 420);
                break;
            case 'speed':
                // 临时增加速度
                player.addTemporaryEffect('speed', 1, 420);
                break;
            case 'firerate':
                // 临时提升射速（减少fireRate值）
                player.addTemporaryEffect('firerate', 25, 420); // 从50减少到25，避免过度提升
                break;
        }
        
        createParticles(this.x, this.y, '#00FFFF', 15);
        soundSystem.playSound('pickup');
    }

    getDistance(target) {
        if (!target) return Infinity;
        const dx = target.x - this.x;
        const dy = target.y - this.y;
        return Math.sqrt(dx * dx + dy * dy);
    }

    draw() {
        const bobY = Math.sin(Date.now() / 200 + this.bobOffset) * 3;
        
        ctx.save();
        ctx.globalAlpha = this.lifetime < 60 ? this.lifetime / 60 : 1;
        
        // 绘制光晕
        const gradient = ctx.createRadialGradient(this.x, this.y + bobY, 0, this.x, this.y + bobY, this.radius * 2);
        gradient.addColorStop(0, 'rgba(0, 255, 255, 0.3)');
        gradient.addColorStop(1, 'rgba(0, 255, 255, 0)');
        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.arc(this.x, this.y + bobY, this.radius * 2, 0, Math.PI * 2);
        ctx.fill();
        
        // 绘制道具
        ctx.fillStyle = '#00FFFF';
        ctx.beginPath();
        ctx.arc(this.x, this.y + bobY, this.radius, 0, Math.PI * 2);
        ctx.fill();
        
        // 绘制图标
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '16px Arial';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        
        const icons = {
            'health': '❤️',
            'damage': '⚔️',
            'speed': '💨',
            'firerate': '🔥'
        };
        
        ctx.fillText(icons[this.type], this.x, this.y + bobY);
        
        ctx.restore();
    }
}

// 粒子效果类
class Particle {
    constructor(x, y, color) {
        this.x = x;
        this.y = y;
        this.vx = (Math.random() - 0.5) * 8;
        this.vy = (Math.random() - 0.5) * 8;
        this.radius = Math.random() * 4 + 2;
        this.color = color;
        this.alpha = 1;
        this.decay = 0.02;
    }

    update() {
        this.x += this.vx;
        this.y += this.vy;
        this.alpha -= this.decay;
        this.vx *= 0.98;
        this.vy *= 0.98;
        this.radius *= 0.98;
    }

    draw() {
        ctx.save();
        ctx.globalAlpha = this.alpha;
        
        const gradient = ctx.createRadialGradient(this.x, this.y, 0, this.x, this.y, this.radius);
        gradient.addColorStop(0, this.color);
        gradient.addColorStop(1, 'transparent');
        
        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.fill();
        
        ctx.restore();
    }
}

// 创建粒子效果
function createParticles(x, y, color, count) {
    for (let i = 0; i < count; i++) {
        particles.push(new Particle(x, y, color));
    }
}

// 碰撞检测
function checkCollision(obj1, obj2) {
    const dx = obj1.x - obj2.x;
    const dy = obj1.y - obj2.y;
    const distance = Math.sqrt(dx * dx + dy * dy);
    return distance < obj1.radius + obj2.radius;
}

// 生成敌人（随机位置）
function spawnEnemy() {
    const side = Math.floor(Math.random() * 4);
    let x, y;
    
    switch(side) {
        case 0:
            x = Math.random() * CANVAS_WIDTH;
            y = -50;
            break;
        case 1:
            x = CANVAS_WIDTH + 50;
            y = Math.random() * CANVAS_HEIGHT;
            break;
        case 2:
            x = Math.random() * CANVAS_WIDTH;
            y = CANVAS_HEIGHT + 50;
            break;
        case 3:
            x = -50;
            y = Math.random() * CANVAS_HEIGHT;
            break;
    }
    
    // 根据波次选择敌人类型
    let type = 'normal';
    if (gameState.wave >= 3 && Math.random() < 0.3) type = 'fast';
    if (gameState.wave >= 5 && Math.random() < 0.2) type = 'tank';
    if (gameState.wave % 10 === 0) type = 'boss';
    
    enemies.push(new Enemy(x, y, type));
}

// 在指定位置生成敌人
function spawnEnemyAt(x, y, type) {
    enemies.push(new Enemy(x, y, type));
}

// 预计算渐变色
const bgGradientColors = [];
const colorSteps = 8;
for (let step = 0; step < colorSteps; step++) {
    const t = step / (colorSteps - 1);
    const r1 = parseInt('#0a0e1a'.slice(1, 3), 16);
    const g1 = parseInt('#0a0e1a'.slice(3, 5), 16);
    const b1 = parseInt('#0a0e1a'.slice(5, 7), 16);
    const r2 = parseInt('#1a2332'.slice(1, 3), 16);
    const g2 = parseInt('#1a2332'.slice(3, 5), 16);
    const b2 = parseInt('#1a2332'.slice(5, 7), 16);
    
    const r = Math.round(r1 + (r2 - r1) * t);
    const g = Math.round(g1 + (g2 - g1) * t);
    const b = Math.round(b1 + (b2 - b1) * t);
    
    bgGradientColors.push(`#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`);
}

// 设置开始界面背景
function setStartScreenBackground() {
    const startScreen = document.getElementById('startScreen');
    if (!startScreen) return;
    
    // 重置样式
    startScreen.classList.remove('has-custom-background');
    
    // 检查是否有自定义开始界面背景
    if (imageLoader && imageLoader.hasStartScreenBackground()) {
        const bgImage = imageLoader.getImage('start_screen_background');
        if (bgImage) {
            // 将图片转换为CSS背景
            const canvas = document.createElement('canvas');
            canvas.width = bgImage.width;
            canvas.height = bgImage.height;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(bgImage, 0, 0);
            
            // 创建背景URL
            const bgUrl = canvas.toDataURL();
            startScreen.style.backgroundImage = `url(${bgUrl})`;
            startScreen.classList.add('has-custom-background');
            console.log('设置开始界面自定义背景');
        }
    } else {
        // 移除自定义背景
        startScreen.style.backgroundImage = '';
    }
}

// 绘制背景
function drawBackground() {
    if (!ctx) return;
    
    // 关闭抗锯齿以获得像素风格
    ctx.imageSmoothingEnabled = false;
    
    // 检查是否有自定义背景图片
    if (imageLoader && imageLoader.hasBackgroundImage()) {
        // 如果没有设置当前背景，设置一个
        if (!gameState.currentBackground) {
            console.log('当前背景为空，立即设置一个');
            gameState.currentBackground = imageLoader.getRandomBackground();
            console.log(`设置当前背景: ${gameState.currentBackground}`);
        }
        
        // 绘制当前背景图片
        const bgImage = imageLoader.getImage(gameState.currentBackground);
        if (bgImage) {
            // 只在第一次绘制时记录，避免刷屏
            if (!this.backgroundDrawn) {
                console.log(`✅ 绘制背景: ${gameState.currentBackground} (${bgImage.width}x${bgImage.height})`);
                this.backgroundDrawn = true;
            }
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(bgImage, 0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
        } else {
            console.log(`❌ 背景图片不存在: ${gameState.currentBackground}，尝试其他背景`);
            // 尝试其他可用背景
            for (let i = 1; i <= 7; i++) {
                const altBg = imageLoader.getImage(`background_${i}`);
                if (altBg) {
                    gameState.currentBackground = `background_${i}`;
                    ctx.drawImage(altBg, 0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
                    console.log(`切换到备用背景: ${gameState.currentBackground}`);
                    break;
                }
            }
        }
    } else {
        // 使用默认渐变背景
        // 优化：使用大块矩形减少绘制调用
        const pixelSize = 8; // 增大像素块提高性能
        
        // 快速绘制渐变背景
        for (let step = 0; step < colorSteps; step++) {
            ctx.fillStyle = bgGradientColors[step];
            const bandHeight = Math.ceil(CANVAS_HEIGHT / colorSteps);
            const currentY = step * bandHeight;
            
            // 一次性绘制整个条带
            ctx.fillRect(0, currentY, CANVAS_WIDTH, bandHeight);
        }
    }
    
    // 优化：减少星星更新频率
    const shouldUpdateStars = frameCount % 2 === 0; // 每2帧更新一次
    
    // 绘制优化的像素化星星
    stars.forEach(star => {
        if (shouldUpdateStars) {
            star.twinkle += 0.066; // 调整为原来的2/3速度
            if (star.twinkle > Math.PI * 2) {
                star.twinkle -= Math.PI * 2;
            }
        }
        
        const alpha = (Math.sin(star.twinkle) + 1) / 2 * 0.8 + 0.2;
        
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = '#FFFFFF';
        
        // 优化：直接绘制小矩形而不是像素块
        const starSize = star.size > 1.5 ? 6 : 4;
        ctx.fillRect(
            Math.floor(star.x - starSize/2),
            Math.floor(star.y - starSize/2),
            starSize,
            starSize
        );
        
        ctx.restore();
    });
}

// 波次管理
let enemiesPerWave = 8 + gameState.wave * 3;
let enemiesSpawned = 0;
let waveDelay = 0;
let waveStartTime = Date.now();
let spawnQueue = []; // 生成队列
let lastSpawnTime = 0;
let spawnInterval = 60; // 每60帧生成一个敌人

// 创建生成队列
function createSpawnQueue() {
    spawnQueue = [];
    
    // 根据波次数量创建生成队列
    for (let i = 0; i < enemiesPerWave; i++) {
        // 随机生成位置
        const side = Math.floor(Math.random() * 4);
        let x, y;
        
        // 计算生成时机（前20s简单，后20s困难）
        let spawnTime;
        if (i < enemiesPerWave / 2) {
            // 前半部分：均匀分布在前20秒
            spawnTime = (i / (enemiesPerWave / 2)) * 20000;
        } else {
            // 后半部分：集中分布在前20秒，让后20s更困难
            spawnTime = 20000 + ((i - enemiesPerWave / 2) / (enemiesPerWave / 2)) * 15000;
        }
        
        // 根据边随机位置
        switch(side) {
            case 0: // 顶部
                x = Math.random() * CANVAS_WIDTH;
                y = -30;
                break;
            case 1: // 右侧
                x = CANVAS_WIDTH + 30;
                y = Math.random() * CANVAS_HEIGHT;
                break;
            case 2: // 底部
                x = Math.random() * CANVAS_WIDTH;
                y = CANVAS_HEIGHT + 30;
                break;
            case 3: // 左侧
                x = -30;
                y = Math.random() * CANVAS_HEIGHT;
                break;
        }
        
        // 根据波次和时间选择敌人类型
        let type = 'normal';
        
        // 基础敌人类型分布
        if (gameState.wave >= 2 && Math.random() < 0.2) type = 'fast';
        if (gameState.wave >= 3 && Math.random() < 0.15) type = 'sniper';
        if (gameState.wave >= 4 && Math.random() < 0.1) type = 'swarm';
        if (gameState.wave >= 5 && Math.random() < 0.15) type = 'armor';
        if (gameState.wave >= 6 && Math.random() < 0.1) type = 'healer';
        if (gameState.wave >= 7 && Math.random() < 0.05) type = 'elite';
        if (gameState.wave >= 8 && Math.random() < 0.08) type = 'ghost';
        
        // Boss特定波次
        if (gameState.wave % 10 === 0 && i === enemiesPerWave - 1) type = 'boss';
        
        // 后20秒增加困难敌人概率（时间困难加成）
        if (spawnTime >= 20000) {
            const difficultyBonus = Math.min(0.3, (spawnTime - 20000) / 20000 * 0.3);
            if (Math.random() < 0.3 + difficultyBonus) type = 'fast';
            if (Math.random() < 0.25 + difficultyBonus) type = 'sniper';
            if (Math.random() < 0.2 + difficultyBonus) type = 'swarm';
            if (Math.random() < 0.25 + difficultyBonus) type = 'armor';
            if (Math.random() < 0.15 + difficultyBonus) type = 'healer';
            if (Math.random() < 0.1 + difficultyBonus) type = 'elite';
            if (Math.random() < 0.12 + difficultyBonus) type = 'ghost';
        }
        
        spawnQueue.push({
            x: x,
            y: y,
            type: type,
            spawnTime: spawnTime,
            spawned: false
        });
    }
}

// 绘制生成位置提示
function drawSpawnIndicators() {
    ctx.save();
    
    const currentTime = Date.now() - waveStartTime;
    
    spawnQueue.forEach(spawn => {
        if (!spawn.spawned) {
            const timeUntilSpawn = spawn.spawnTime - currentTime;
            
            if (timeUntilSpawn <= 3000 && timeUntilSpawn > 0) {
                // 3秒内即将生成，显示警告
                const warningAlpha = Math.max(0.2, 1 - (timeUntilSpawn / 3000));
                ctx.strokeStyle = `rgba(255, 0, 0, ${warningAlpha})`;
                ctx.lineWidth = 2;
                ctx.setLineDash([5, 5]);
                
                // 绘制生成圈提示
                ctx.beginPath();
                ctx.arc(spawn.x, spawn.y, 25 + (1 - warningAlpha) * 10, 0, Math.PI * 2);
                ctx.stroke();
                
                // 绘制倒计时
                if (timeUntilSpawn <= 1000) {
                    ctx.fillStyle = `rgba(255, 0, 0, ${warningAlpha})`;
                    ctx.font = 'bold 20px Arial';
                    ctx.textAlign = 'center';
                    ctx.textBaseline = 'middle';
                    ctx.fillText(Math.ceil(timeUntilSpawn / 1000), spawn.x, spawn.y);
                } else {
                    ctx.fillStyle = `rgba(255, 0, 0, ${warningAlpha})`;
                    ctx.font = 'bold 16px Arial';
                    ctx.textAlign = 'center';
                    ctx.textBaseline = 'middle';
                    ctx.fillText('!', spawn.x, spawn.y);
                }
            }
        }
    });
    
    ctx.restore();
}

function manageWaves() {
    // 游戏暂停时不生成怪物，但允许波次结束检查
    if (enemies.length === 0 && enemiesSpawned >= enemiesPerWave) {
        // 波次结束
        const waveEndTime = Date.now();
        gameState.survivalTime += Math.floor((waveEndTime - waveStartTime) / 1000);
        
        gameState.wave++;
        enemiesPerWave = 8 + gameState.wave * 3;
        enemiesSpawned = 0;
        waveDelay = 180; // 3秒延迟
        waveStartTime = waveEndTime;
        
        // 在波次结束时立即创建新的生成队列，而不是清空
        createSpawnQueue();
        
        // 每波开始时随机选择新背景
        console.log(`波次结束，检查背景切换...`);
        console.log(`- imageLoader存在: ${!!imageLoader}`);
        console.log(`- hasBackgroundImage(): ${imageLoader ? imageLoader.hasBackgroundImage() : 'N/A'}`);
        
        if (imageLoader && imageLoader.hasBackgroundImage()) {
            const oldBg = gameState.currentBackground;
            gameState.currentBackground = imageLoader.getRandomBackground();
            console.log(`新关卡随机背景: ${oldBg} -> ${gameState.currentBackground}`);
        } else {
            console.log(`背景切换失败，条件不满足`);
            // 强制尝试设置背景
            if (imageLoader) {
                const availableBackgrounds = [];
                for (let i = 1; i <= 7; i++) {
                    const bgImg = imageLoader.getImage(`background_${i}`);
                    if (bgImg && bgImg.width > 0) {
                        availableBackgrounds.push(`background_${i}`);
                    }
                }
                if (availableBackgrounds.length > 0) {
                    gameState.currentBackground = availableBackgrounds[Math.floor(Math.random() * availableBackgrounds.length)];
                    console.log(`强制设置背景: ${gameState.currentBackground}`);
                }
            }
        }
        
        // 波次奖励
        gameState.experience += gameState.wave * 5;
    }
    
    if (waveDelay > 0) {
        waveDelay--;
        
        // 显示波次提示
        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 48px Arial';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`第 ${gameState.wave} 波`, CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2);
        return;
    }
    
    // 如果游戏暂停，不生成新怪物
    if (gameState.paused) {
        return;
    }
    
    // 初始化生成队列（第一波）
    if (spawnQueue.length === 0) {
        createSpawnQueue();
    }
    
    // 按时间生成敌人
    const currentTime = Date.now() - waveStartTime;
    spawnQueue.forEach(spawn => {
        if (!spawn.spawned && currentTime >= spawn.spawnTime) {
            spawnEnemyAt(spawn.x, spawn.y, spawn.type);
            spawn.spawned = true;
            enemiesSpawned++;
            
            // 创建生成特效
            createParticles(spawn.x, spawn.y, '#FF00FF', 8);
            soundSystem.playSound('hit');
        }
    });
    
    // 绘制生成位置提示
    drawSpawnIndicators();
}

// 升级系统
function checkLevelUp() {
    if (gameState.experience >= gameState.experienceToNextLevel) {
        gameState.level++;
        gameState.experience -= gameState.experienceToNextLevel;
        gameState.experienceToNextLevel = gameState.level * 100;
        showUpgradeMenu();
        soundSystem.playSound('levelup');
    }
}

function showUpgradeMenu() {
    gameState.paused = true;
    gameState.pauseMenu = false; // 标记这是升级菜单，不是暂停菜单
    const upgradeMenu = document.getElementById('upgradeMenu');
    const upgradeOptions = document.getElementById('upgradeOptions');
    
    if (!upgradeMenu || !upgradeOptions) {
        return; // DOM元素未找到，直接返回
    }
    
    upgradeOptions.innerHTML = '';
    
    const availableUpgrades = [
        { name: '💪 生命强化', description: '最大生命值+30，恢复满血', effect: () => { player.maxHealth += 30; player.health = player.maxHealth; }},
        { name: '⚔️ 攻击强化', description: '伤害+10', effect: () => { player.damage += 10; }},
        { name: '🔥 射速强化', description: '射击间隔-50ms', effect: () => { player.fireRate = Math.max(100, player.fireRate - 50); }},
        { name: '💨 速度强化', description: '移动速度+1', effect: () => { player.speed += 1; }},
        { name: '🔫 双持武器', description: '同时发射两颗子弹', effect: () => { if (!player.weapons.includes('dual')) player.weapons.push('dual'); }},
        { name: '🎯 三连发', description: '同时发射三颗扇形子弹', effect: () => { if (!player.weapons.includes('triple')) player.weapons.push('triple'); }}
    ];
    
    const selectedUpgrades = [];
    const tempUpgrades = [...availableUpgrades];
    
    for (let i = 0; i < Math.min(3, tempUpgrades.length); i++) {
        const randomIndex = Math.floor(Math.random() * tempUpgrades.length);
        selectedUpgrades.push(tempUpgrades[randomIndex]);
        tempUpgrades.splice(randomIndex, 1);
    }
    
    selectedUpgrades.forEach((upgrade) => {
        const option = document.createElement('div');
        option.className = 'upgrade-option';
        option.innerHTML = `
            <h3>${upgrade.name}</h3>
            <p>${upgrade.description}</p>
        `;
        option.onclick = () => {
            upgrade.effect();
            upgradeMenu.style.display = 'none';
            gameState.paused = false;
            // 不需要重启游戏循环，它会自动继续
        };
        upgradeOptions.appendChild(option);
    });
    
    if (upgradeMenu) {
        upgradeMenu.style.display = 'block';
    }
}

// 更新UI
function updateUI() {
    // 检查DOM元素是否存在
    const healthEl = document.getElementById('health');
    const scoreEl = document.getElementById('score');
    const waveEl = document.getElementById('wave');
    const levelEl = document.getElementById('level');
    const expBarEl = document.getElementById('expBar');
    
    if (!healthEl || !scoreEl || !waveEl || !levelEl || !expBarEl) {
        return; // DOM元素未加载完成，直接返回
    }
    
    // 检查player是否存在
    if (player && player.health !== undefined) {
        healthEl.textContent = Math.max(0, Math.floor(player.health));
    } else {
        healthEl.textContent = '100';
    }
    
    scoreEl.textContent = gameState.score;
    waveEl.textContent = gameState.wave;
    levelEl.textContent = gameState.level;
    
    // 更新经验条
    const expPercentage = (gameState.experience / gameState.experienceToNextLevel) * 100;
    expBarEl.style.width = expPercentage + '%';
    
    // 调试信息 - 监控时间流速问题（仅在开发模式下输出）
    if (player && frameCount % 60 === 0 && false) { // 已禁用调试输出
        const timeSinceLastShot = Date.now() - player.lastShot;
        const expectedShotsPerSecond = 1000 / player.fireRate;
        console.log(`🔍 时间监控 - 波次: ${gameState.wave}, 玩家速度: ${player.speed}, 射速间隔: ${player.fireRate}ms, 上次射击距今: ${timeSinceLastShot}ms, 期望射速: ${expectedShotsPerSecond}/秒`);
    }
}

// 游戏循环
let player;
let frameCount = 0;

function gameLoop() {
    if (!gameState.running) return;
    
    // 确保player存在
    if (!player) {
        requestAnimationFrame(gameLoop);
        return;
    }
    
    // 如果游戏暂停，只绘制背景和UI，不更新游戏逻辑
    if (gameState.paused) {
        drawBackground();
        updateUI();
        requestAnimationFrame(gameLoop);
        return;
    }
    
    frameCount++;
    
    // 绘制背景
    drawBackground();
    
    // 更新游戏对象
    player.update();
    
    // 更新子弹
    bullets = bullets.filter(bullet => {
        bullet.update();
        
        for (let i = enemies.length - 1; i >= 0; i--) {
            if (checkCollision(bullet, enemies[i])) {
                if (enemies[i].takeDamage(bullet.damage)) {
                    enemies.splice(i, 1);
                }
                return false;
            }
        }
        
        return !bullet.isOutOfBounds();
    });
    
    // 更新敌人
    enemies.forEach(enemy => enemy.update());
    
    // 检查敌人与玩家碰撞
    enemies.forEach(enemy => {
        if (player && checkCollision(enemy, player)) {
            player.takeDamage(enemy.damage);
            enemies.splice(enemies.indexOf(enemy), 1);
        }
    });
    
    // 更新道具
    powerUps = powerUps.filter(powerUp => powerUp.update());
    
    // 更新粒子
    particles = particles.filter(particle => {
        particle.update();
        return particle.alpha > 0 && particle.radius > 0.5;
    });
    
    // 管理波次
    manageWaves();
    
    // 检查升级
    checkLevelUp();
    
    // 绘制所有对象
    particles.forEach(particle => particle.draw());
    powerUps.forEach(powerUp => powerUp.draw());
    bullets.forEach(bullet => bullet.draw());
    enemies.forEach(enemy => enemy.draw());
    player.draw();
    
    // 绘制特效
    if (frameCount % 10 === 0 && player && player.invulnerable) {
        createParticles(player.x, player.y, '#FFFF00', 2);
    }
    
    // 更新UI
    updateUI();
    
    requestAnimationFrame(gameLoop);
}

// 游戏控制
// 防止游戏重复启动的标志
let isStartingGame = false;

function startGame() {
    // 防止重复启动游戏
    if (isStartingGame) {
        console.warn('⚠️ 游戏正在启动中，忽略重复调用');
        return;
    }
    
    isStartingGame = true;
    
    // 立即设置游戏为运行状态
    gameState.running = true;
    
    // 确保canvas和ctx已初始化
    if (!initializeCanvas()) {
        console.error('Failed to initialize canvas!');
        gameState.running = false;
        return;
    }
    
    // 游戏开始时选择随机背景
    if (imageLoader && imageLoader.hasBackgroundImage()) {
        gameState.currentBackground = imageLoader.getRandomBackground();
    } else {
        // 强制设置第一个可用背景
        if (imageLoader) {
            for (let i = 1; i <= 7; i++) {
                const bgImg = imageLoader.getImage(`background_${i}`);
                if (bgImg && bgImg.width > 0) {
                    gameState.currentBackground = `background_${i}`;
                    break;
                }
            }
        }
    }
    
    const startScreen = document.getElementById('startScreen');
    if (startScreen) {
        startScreen.style.display = 'none';
    }
    
    // 显示暂停按钮
    const pauseButton = document.getElementById('pauseButton');
    if (pauseButton) {
        pauseButton.style.display = 'block';
        pauseButton.innerHTML = '⏸️ 暂停';
    }
    
    // 初始化音效系统 - 延迟初始化避免浏览器音频限制
    if (!soundSystem.audioContext) {
        soundSystem.init();
    }
    
    // 重置游戏状态
    gameState = {
        running: true,
        paused: false,
        pauseMenu: false,
        score: 0,
        wave: 1,
        level: 1,
        experience: 0,
        experienceToNextLevel: 100,
        kills: 0,
        damageDealt: 0,
        survivalTime: 0
    };
    
    // 彻底清理所有游戏状态
    if (player) {
        player.temporaryEffects = []; // 清空所有临时效果
        player.speed = 2; // 重置速度
        player.damage = 10; // 重置伤害
        player.fireRate = 500; // 重置射速
    }
    
    // 创建新的玩家对象，完全重置状态
    player = new Player();
    player.lastShot = Date.now(); // 立即设置射击时间，避免首次连发
    
    // 完全重置所有游戏对象
    bullets = [];
    enemies = [];
    particles = [];
    powerUps = [];
    
    console.log(`🎮 新游戏开始 - 玩家初始状态: 速度=${player.speed}, 射速间隔=${player.fireRate}ms, 临时效果=${player.temporaryEffects.length}个`);
    
    enemiesPerWave = 8 + gameState.wave * 3;
    enemiesSpawned = 0;
    waveDelay = 0;
    waveStartTime = Date.now();
    frameCount = 0;
    
    console.log('🎮 游戏正式开始！');
    
    // 重置启动标志
    isStartingGame = false;
    
    gameLoop();
}

function gameOver() {
    gameState.running = false;
    
    const finalTime = Date.now();
    gameState.survivalTime += Math.floor((finalTime - waveStartTime) / 1000);
    
    const finalScoreEl = document.getElementById('finalScore');
    const finalWaveEl = document.getElementById('finalWave');
    const finalLevelEl = document.getElementById('finalLevel');
    const gameOverEl = document.getElementById('gameOver');
    const pauseButton = document.getElementById('pauseButton');
    
    if (finalScoreEl) finalScoreEl.textContent = gameState.score;
    if (finalWaveEl) finalWaveEl.textContent = gameState.wave;
    if (finalLevelEl) finalLevelEl.textContent = gameState.level;
    if (gameOverEl) gameOverEl.style.display = 'block';
    
    // 隐藏暂停按钮
    if (pauseButton) {
        pauseButton.style.display = 'none';
    }
    
    soundSystem.playSound('gameover');
}

function restartGame() {
    // 立即停止当前游戏，防止多重循环
    gameState.running = false;
    
    // 隐藏所有可能显示的菜单
    const gameOverEl = document.getElementById('gameOver');
    const pauseMenu = document.getElementById('pauseMenu');
    
    if (gameOverEl) {
        gameOverEl.style.display = 'none';
    }
    if (pauseMenu) {
        pauseMenu.style.display = 'none';
    }
    
    // 等待一帧确保游戏循环完全停止
    setTimeout(() => {
        // 彻底清理所有状态，防止时间累积问题
        bullets = [];
        enemies = [];
        particles = [];
        powerUps = [];
        
        // 重置帧计数器
        frameCount = 0;
        
        console.log('🔄 游戏重启完成，所有状态已重置');
        
        startGame();
    }, 16); // 等待一帧（约16ms）
}

function backToStartMenu() {
    // 停止游戏运行
    gameState.running = false;
    
    // 隐藏所有可能显示的菜单
    const gameOverEl = document.getElementById('gameOver');
    const pauseMenu = document.getElementById('pauseMenu');
    const upgradeMenu = document.getElementById('upgradeMenu');
    const pauseButton = document.getElementById('pauseButton');
    
    if (gameOverEl) {
        gameOverEl.style.display = 'none';
    }
    if (pauseMenu) {
        pauseMenu.style.display = 'none';
    }
    if (upgradeMenu) {
        upgradeMenu.style.display = 'none';
    }
    if (pauseButton) {
        pauseButton.style.display = 'none';
    }
    
    // 显示开始界面
    const startScreen = document.getElementById('startScreen');
    if (startScreen) {
        startScreen.style.display = 'flex';
        
        // 设置开始界面背景
        setStartScreenBackground();
    }
    
    // 清空游戏对象
    bullets = [];
    enemies = [];
    particles = [];
    powerUps = [];
    player = null;
    
    // 重置游戏状态
    gameState = {
        running: false,
        paused: false,
        pauseMenu: false,
        score: 0,
        wave: 1,
        level: 1,
        experience: 0,
        experienceToNextLevel: 100,
        kills: 0,
        damageDealt: 0,
        survivalTime: 0
    };
}

// 暂停功能
function togglePause() {
    // 如果游戏没运行，或者正在升级菜单中，不允许暂停
    if (!gameState.running) return;
    
    // 如果当前在升级菜单，不允许暂停
    if (gameState.paused && !gameState.pauseMenu) return;
    
    gameState.paused = !gameState.paused;
    gameState.pauseMenu = gameState.paused;
    
    const pauseMenu = document.getElementById('pauseMenu');
    const pauseButton = document.getElementById('pauseButton');
    
    if (gameState.paused) {
        if (pauseMenu) {
            pauseMenu.style.display = 'flex';
        }
        if (pauseButton) {
            pauseButton.innerHTML = '▶️ 继续';
        }
    } else {
        if (pauseMenu) {
            pauseMenu.style.display = 'none';
        }
        if (pauseButton) {
            pauseButton.innerHTML = '⏸️ 暂停';
        }
    }
}

// 输入处理
document.addEventListener('keydown', (e) => {
    keys[e.key] = true;
    
    // ESC或P键暂停
    if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
        e.preventDefault();
        togglePause();
    }
});

document.addEventListener('keyup', (e) => {
    keys[e.key] = false;
});

// 初始化游戏
window.onload = async () => {
    // 预先初始化canvas
    if (!initializeCanvas()) {
        console.error('游戏初始化失败：无法获取canvas');
        return;
    }
    
    // 尝试加载自定义像素图像，但不阻止游戏启动
    try {
        const imagesLoaded = await loadCustomImages();
        console.log('自定义图像加载结果:', imagesLoaded);
        
        // 图片加载完成后，设置开始界面背景
        if (imagesLoaded) {
            setStartScreenBackground();
        }
        
        const startScreen = document.getElementById('startScreen');
        if (startScreen) {
            startScreen.style.display = 'flex';
            
            if (!imagesLoaded) {
                // 显示图像未加载的提示，但游戏仍然可用
                const loadingInfo = document.createElement('div');
                loadingInfo.style.color = '#FFFF00';
                loadingInfo.style.marginTop = '10px';
                loadingInfo.textContent = '⚠️ 部分图像资源缺失，使用默认像素绘制';
                startScreen.appendChild(loadingInfo);
            }
        }
    } catch (error) {
        console.error('图像加载失败，使用默认绘制:', error);
        
        const startScreen = document.getElementById('startScreen');
        if (startScreen) {
            startScreen.style.display = 'flex';
            
            const loadingInfo = document.createElement('div');
            loadingInfo.style.color = '#FF6600';
            loadingInfo.style.marginTop = '10px';
            loadingInfo.textContent = '⚠️ 图像加载失败，使用默认像素绘制';
            startScreen.appendChild(loadingInfo);
        }
    }
    
    // 确保暂停按钮在开始界面时隐藏
    const pauseButton = document.getElementById('pauseButton');
    if (pauseButton) {
        pauseButton.style.display = 'none';
    }
};