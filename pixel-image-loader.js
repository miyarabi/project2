// 自定义像素图像加载器
class PixelImageLoader {
    constructor() {
        this.images = {};
        this.loadedImages = 0;
        this.totalImages = 0;
    }
    
    // 加载单个像素图像
    loadImage(name, filePath) {
        return new Promise((resolve, reject) => {
            console.log(`开始加载图像: ${name} -> ${filePath}`);
            const img = new Image();
            img.onload = () => {
                console.log(`图像加载成功: ${name} (${img.width}x${img.height})`);
                // 确保图像是像素风格
                const canvas = document.createElement('canvas');
                const ctx = canvas.getContext('2d');
                canvas.width = img.width;
                canvas.height = img.height;
                
                // 关闭抗锯齿
                ctx.imageSmoothingEnabled = false;
                ctx.drawImage(img, 0, 0);
                
                this.images[name] = canvas;
                console.log(`图像处理完成: ${name}`);
                resolve();
            };
            img.onerror = (error) => {
                console.error(`图像加载失败: ${name} -> ${filePath}`, error);
                reject(error);
            };
            img.src = filePath;
        });
    }
    
    // 加载所有图像
    async loadAllImages(imageConfigs) {
        this.totalImages = imageConfigs.length;
        this.loadedImages = 0;
        
        try {
            const promises = imageConfigs.map(config => 
                this.loadImage(config.name, config.path)
                    .then(() => {
                        this.loadedImages++;
                        console.log(`已加载: ${config.name}`);
                    })
                    .catch(error => {
                        console.warn(`加载失败: ${config.name}`, error);
                        // 继续加载其他图像，不中断整个过程
                    })
            );
            
            await Promise.allSettled(promises);
            console.log(`图像加载完成: ${this.loadedImages}/${this.totalImages}`);
            return this.loadedImages > 0; // 至少加载了一张图像就算成功
        } catch (error) {
            console.error('批量图像加载失败:', error);
            return false;
        }
    }
    
    // 获取图像
    getImage(name) {
        return this.images[name];
    }
    
    // 绘制像素图像
    drawPixelImage(ctx, imageName, x, y, width, height, scale = 1) {
        const img = this.getImage(imageName);
        if (!img) return false;
        
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(
            img,
            x - (width * scale) / 2,
            y - (height * scale) / 2,
            width * scale,
            height * scale
        );
        return true;
    }
    
    // 绘制精灵图中的特定帧
    drawSpriteFrame(ctx, spritesheetName, frameIndex, frameWidth, frameHeight, x, y, scale = 1) {
        const spritesheet = this.getImage(spritesheetName);
        if (!spritesheet) return false;
        
        ctx.imageSmoothingEnabled = false;
        
        // 计算源矩形位置
        const totalFrames = Math.floor(spritesheet.width / frameWidth);
        const actualFrameIndex = Math.min(frameIndex, totalFrames - 1);
        const srcX = actualFrameIndex * frameWidth;
        
        // 绘制指定帧
        ctx.drawImage(
            spritesheet,
            srcX, 0, frameWidth, frameHeight,  // 源矩形
            x - (frameWidth * scale) / 2,     // 目标X
            y - (frameHeight * scale) / 2,    // 目标Y
            frameWidth * scale,                // 目标宽度
            frameHeight * scale                // 目标高度
        );
        return true;
    }
    
    // 检查是否有玩家图像可用
    hasPlayerImage() {
        const spritesheet = this.getImage('player_spritesheet');
        const idle = this.getImage('player_idle');
        return spritesheet || idle;
    }
    
    // 检查是否有背景图像可用
    hasBackgroundImage() {
        // 检查多背景
        for (let i = 1; i <= 7; i++) {
            const bgImg = this.getImage(`background_${i}`);
            if (bgImg && bgImg.width > 0) {
                return true;
            }
        }
        
        return false;
    }
    
    // 获取随机背景
    getRandomBackground() {
        const availableBackgrounds = [];
        
        // 收集所有可用的多背景
        for (let i = 1; i <= 7; i++) {
            const bgImg = this.getImage(`background_${i}`);
            if (bgImg && bgImg.width > 0) {
                availableBackgrounds.push(`background_${i}`);
            }
        }
        
        // 如果没有多背景，返回null
        if (availableBackgrounds.length === 0) {
            return null; // 没有背景图片
        }
        
        // 随机选择一个可用背景
        const randomIndex = Math.floor(Math.random() * availableBackgrounds.length);
        const selectedBg = availableBackgrounds[randomIndex];
        return selectedBg;
    }
    
    // 检查是否有开始界面背景
    hasStartScreenBackground() {
        const bgImg = this.getImage('start_screen_background');
        if (bgImg && bgImg.width > 0) {
            console.log(`找到开始界面背景: start_screen_background (${bgImg.width}x${bgImg.height})`);
            return true;
        }
        console.log('没有找到开始界面背景');
        return false;
    }
}

// 全局图像加载器
const imageLoader = new PixelImageLoader();

// 图像配置 - 只包含实际存在的图像文件
const IMAGE_CONFIGS = [
    // 动态加载多背景图片
    {
        name: 'background_1',
        path: './assets/background/background_1.png', // 背景1
        width: 1200,
        height: 800
    },
    {
        name: 'background_2',
        path: './assets/background/background_2.png', // 背景2
        width: 1200,
        height: 800
    },
    {
        name: 'background_3',
        path: './assets/background/background_3.png', // 背景3
        width: 1200,
        height: 800
    },
    {
        name: 'background_4',
        path: './assets/background/background_4.png', // 背景4
        width: 1200,
        height: 800
    },
    {
        name: 'background_5',
        path: './assets/background/background_5.png', // 背景5
        width: 1200,
        height: 800
    },
    {
        name: 'background_6',
        path: './assets/background/background_6.png', // 背景6
        width: 1200,
        height: 800
    },
    {
        name: 'background_7',
        path: './assets/background/background_7.png', // 背景7
        width: 1200,
        height: 800
    },

    // 开始界面专用背景
    {
        name: 'start_screen_background',
        path: './assets/background/start_screen_background.png', // 开始界面背景
        width: 1200,
        height: 800
    },
    {
        name: 'player_idle',
        path: './assets/player/idle.png', // 玩家静止图像
        width: 50,
        height: 50
    }
    // 注意：敌人图像文件不存在，已移除相关配置
    // 游戏将使用默认绘制方式渲染敌人
];

// 异步加载所有图像 - 修复版本
async function loadCustomImages() {
    try {
        console.log('检查自定义图像...');
        
        // 先尝试检查文件是否存在
        try {
            const response = await fetch('./assets/player/idle.png');
            if (response.ok) {
                console.log('发现assets文件夹，开始加载自定义图像...');
                
                // 同步加载，确保图片加载完成再继续
                const success = await imageLoader.loadAllImages(IMAGE_CONFIGS);
                console.log(`图像加载完成: ${imageLoader.loadedImages}/${imageLoader.totalImages}`);
                
                if (success && imageLoader.loadedImages > 0) {
                    console.log(`成功加载了 ${imageLoader.loadedImages} 张自定义图像`);
                    
                    // 验证关键图片是否加载成功
                    const idleImg = imageLoader.getImage('player_idle');
                    const spriteImg = imageLoader.getImage('player_spritesheet');
                    
                    console.log('玩家图像验证:');
                    console.log('- idle:', idleImg ? `✅ (${idleImg.width}×${idleImg.height})` : '❌');
                    console.log('- spritesheet:', spriteImg ? `✅ (${spriteImg.width}×${spriteImg.height})` : '❌');
                    
                    return true;
                } else {
                    console.log('自定义图像加载失败，使用默认绘制');
                    return false;
                }
            } else {
                console.log('未找到assets文件夹，使用默认绘制');
                return false;
            }
        } catch (fetchError) {
            console.log('无法访问assets文件夹，使用默认绘制:', fetchError);
            return false;
        }
    } catch (error) {
        console.error('图像检查失败:', error);
        return false;
    }
}