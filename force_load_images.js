// 强制图像加载脚本 - 解决异步加载问题
function forceLoadPlayerImages() {
    return new Promise((resolve) => {
        let loadedCount = 0;
        const totalImages = 1;
        
        function checkComplete() {
            loadedCount++;
            if (loadedCount >= totalImages) {
                resolve();
            }
        }
        
        // 强制加载idle图像
        const idleImg = new Image();
        idleImg.onload = () => {
            if (imageLoader) {
                // 直接添加到imageLoader中
                const canvas = document.createElement('canvas');
                const ctx = canvas.getContext('2d');
                canvas.width = idleImg.width;
                canvas.height = idleImg.height;
                ctx.imageSmoothingEnabled = false;
                ctx.drawImage(idleImg, 0, 0);
                imageLoader.images['player_idle'] = canvas;
            }
            checkComplete();
        };
        idleImg.onerror = checkComplete;
        idleImg.src = './assets/player/idle.png';
        
        // spritesheet.png 不存在，跳过加载
        
        // 设置超时
        setTimeout(() => {
            resolve();
        }, 3000);
    });
}

// 游戏开始后立即执行
setTimeout(() => {
    if (typeof imageLoader !== 'undefined') {
        console.log('开始强制加载玩家图像...');
        forceLoadPlayerImages().then(() => {
            console.log('强制图像加载完成');
        });
    }
}, 1000);