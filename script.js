// Simple DOM-based catch-the-drops game

// Elements
const startButton = document.getElementById('start-button');
const gameContainer = document.getElementById('game-container');
const bucketEl = document.getElementById('bucket');
const fieldEl = document.getElementById('field');
const timerEl = document.getElementById('timer');
const endScreen = document.getElementById('end-screen');
const finalScoreEl = document.getElementById('final-score');
const restartButton = document.getElementById('restart-button');
const endHomeButton = document.getElementById('end-home-button');
const difficultyButtons = Array.from(document.querySelectorAll('.difficulty-option'));
const difficultyMessage = document.getElementById('difficulty-message');
const difficultyDescription = document.getElementById('difficulty-description');
const achievementEl = document.getElementById('achievement');

// Game settings
const GAME_SECONDS = 120; // 2 minutes
const GRAVITY = 2000; // px/s^2 for jump physics
const MOVE_SPEED = 420; // px/s horizontal
const JUMP_SPEED = 780; // px/s initial jump velocity
const DIFFICULTY_SETTINGS = {
	easy: { spawnInterval: 450, speedMultiplier: 0.85 },
	normal: { spawnInterval: 400, speedMultiplier: 1 },
	hard: { spawnInterval: 350, speedMultiplier: 1.15, brownChance: 0.2 }
};

let score = 0;
let drops = []; // {el, x, y, vy, speed, isBad}
let lastTime = null;
let animId = null;
let spawnTimer = null;
let gameEndAt = 0;
let currentDifficulty = 'normal';
let keys = { left: false, right: false, up: false };
let paused = false;
let remainingMsAtPause = 0;
let achievementTimer = null;

// Pause UI elements
const pauseButton = document.getElementById('pause-button');
const pauseScreen = document.getElementById('pause-screen');
const resumeButton = document.getElementById('resume-button');
const pauseRestartButton = document.getElementById('pause-restart-button');
const homeButton = document.getElementById('home-button');

function formatTime(seconds){
	const m = Math.floor(seconds/60).toString();
	const s = (seconds%60).toString().padStart(2,'0');
	return `${m}:${s}`;
}

function resetState(){
	score = 0;
	bucketEl.textContent = score;
	drops.forEach(d => d.el.remove());
	drops = [];
	lastTime = null;
	if(achievementTimer) clearTimeout(achievementTimer);
	achievementEl.classList.add('hidden');
	achievementEl.textContent = '';
}

function showAchievement(message){
	achievementEl.textContent = `🏆 ${message}`;
	achievementEl.classList.remove('hidden');
	if(achievementTimer) clearTimeout(achievementTimer);
	achievementTimer = setTimeout(() => {
		achievementEl.classList.add('hidden');
		achievementEl.textContent = '';
	}, 1800);
}

function setDifficulty(difficulty){
	currentDifficulty = difficulty;
	difficultyButtons.forEach(button => {
		const isActive = button.dataset.difficulty === difficulty;
		button.classList.toggle('active', isActive);
		button.setAttribute('aria-pressed', isActive ? 'true' : 'false');
	});
	const descriptions = {
		easy: 'Drops fall a little slower, so the game is easier to play.',
		normal: 'Balanced gameplay with the standard drop speed.',
		hard: 'Drops fall faster and dirty drops lower your score.'
	};
	if(difficultyMessage){
		difficultyMessage.textContent = `Selected: ${difficulty.charAt(0).toUpperCase() + difficulty.slice(1)} mode.`;
	}
	if(difficultyDescription){
		difficultyDescription.textContent = descriptions[difficulty] || '';
	}
}

function showStartScreen(){
	document.getElementById('start-screen').classList.remove('hidden');
	gameContainer.classList.add('hidden');
	gameContainer.setAttribute('aria-hidden','true');
	pauseScreen.classList.add('hidden');
	pauseButton.classList.add('hidden');
	endScreen.classList.add('hidden');
	paused = false;
	if(spawnTimer) clearInterval(spawnTimer);
	if(animId) cancelAnimationFrame(animId);
	resetState();
}

function startGame(){
	if(!currentDifficulty){
		if(difficultyMessage){
			difficultyMessage.textContent = 'Please choose a difficulty mode before starting.';
		}
		return;
	}
	resetState();
	document.getElementById('start-screen').classList.add('hidden');
	gameContainer.classList.remove('hidden');
	gameContainer.setAttribute('aria-hidden','false');
	endScreen.classList.add('hidden');
	pauseScreen.classList.add('hidden');
	paused = false;
	pauseButton.classList.remove('hidden');
	pauseButton.setAttribute('aria-pressed','false');

	// set end time
	gameEndAt = Date.now() + GAME_SECONDS*1000;
	timerEl.textContent = formatTime(GAME_SECONDS);

	// spawn drops at regular intervals
	if(spawnTimer) clearInterval(spawnTimer);
	spawnTimer = setInterval(spawnDrop, DIFFICULTY_SETTINGS[currentDifficulty].spawnInterval);

	// animation
	animId = requestAnimationFrame(loop);
}

function endGame(){
	if(spawnTimer) clearInterval(spawnTimer);
	if(animId) cancelAnimationFrame(animId);
	endScreen.classList.remove('hidden');
	finalScoreEl.textContent = score;
	// hide pause controls when game ends
	pauseButton.classList.add('hidden');
	pauseScreen.classList.add('hidden');
}

function spawnDrop(){
	// Create a drop element and give it physics params
	const drop = document.createElement('div');
	const settings = DIFFICULTY_SETTINGS[currentDifficulty];
	const isBad = currentDifficulty === 'hard' && Math.random() < (settings.brownChance || 0);
	drop.className = isBad ? 'drop bad-drop' : 'drop';
	fieldEl.appendChild(drop);

	const fieldRect = fieldEl.getBoundingClientRect();
	const x = Math.random() * (fieldRect.width - 40) + 20; // px
	const y = -30; // start above field
	const baseSpeed = 160 + Math.random()*220; // px/s downward
	const speed = baseSpeed * settings.speedMultiplier;

	drops.push({ el: drop, x, y, vy: speed, isBad });
	drop.style.left = x + 'px';
	drop.style.top = y + 'px';
}

function loop(ts){
	if(!lastTime) lastTime = ts;
	const dt = Math.min(0.05, (ts - lastTime)/1000); // cap dt
	lastTime = ts;

	// Update bucket position using coordinates local to the field
	const fieldRect = fieldEl.getBoundingClientRect();
	const grassRect = document.getElementById('grass').getBoundingClientRect();
	const grassLocalTop = grassRect.top - fieldRect.top; // y within field

	// bucket physics stored on element (local coords)
	if(bucketEl._vx === undefined){ bucketEl._vx = 0; bucketEl._vy = 0; bucketEl._x = fieldRect.width/2 - bucketEl.offsetWidth/2; bucketEl._y = grassLocalTop - bucketEl.offsetHeight; }

	// horizontal control
	bucketEl._vx = 0;
	if(keys.left) bucketEl._vx = -MOVE_SPEED;
	if(keys.right) bucketEl._vx = MOVE_SPEED;

	// jump (allow only when on ground)
	const bucketHeight = bucketEl.offsetHeight;
	const groundYLocal = grassLocalTop; // top of grass within field
	if(keys.up && Math.abs(bucketEl._vy) < 0.001 && Math.abs(bucketEl._y - (groundYLocal - bucketHeight)) < 2){
		bucketEl._vy = -JUMP_SPEED;
	}

	// apply gravity
	bucketEl._vy = (bucketEl._vy || 0) + GRAVITY * dt;

	// integrate (local coords)
	bucketEl._x = (bucketEl._x || fieldRect.width/2) + bucketEl._vx * dt;
	bucketEl._y = (bucketEl._y || (groundYLocal - bucketHeight)) + bucketEl._vy * dt;

	// clamp to field horizontally
	if(bucketEl._x < 8) bucketEl._x = 8;
	if(bucketEl._x > fieldRect.width - bucketEl.offsetWidth - 8) bucketEl._x = fieldRect.width - bucketEl.offsetWidth - 8;

	// ground collision
	if(bucketEl._y > groundYLocal - bucketEl.offsetHeight){
		bucketEl._y = groundYLocal - bucketEl.offsetHeight;
		bucketEl._vy = 0;
	}

	// apply to DOM (position relative to field)
	bucketEl.style.left = bucketEl._x + 'px';
	bucketEl.style.top = bucketEl._y + 'px';

	// update drops
	for(let i = drops.length - 1; i >= 0; i--){
		const d = drops[i];
		d.y += d.vy * dt;
		d.el.style.top = d.y + 'px';

		// If the drop hits the grass, remove it (no passing through)
		const dropHeight = d.el.offsetHeight || 20;
		if(d.y + dropHeight >= groundYLocal){
			// simple disappearance on contact with grass
			d.el.remove();
			drops.splice(i,1);
			continue;
		}

		// collision with bucket: simple bounding-box test
		const dropRect = d.el.getBoundingClientRect();
		const bucketRect = bucketEl.getBoundingClientRect();
		if(dropRect.left + dropRect.width*0.5 > bucketRect.left && dropRect.left + dropRect.width*0.5 < bucketRect.right && dropRect.bottom >= bucketRect.top && dropRect.top <= bucketRect.bottom){
			// caught
			if(d.isBad){
				score -= 1;
			} else {
				score += 1;
				if(score === 50){
					showAchievement('50 Drops Caught! Keep Going!');
				} else if(score === 100){
					showAchievement('100 Drops Caught! Keep Going!');
				}
			}
			bucketEl.textContent = score;
			d.el.remove();
			drops.splice(i,1);
			continue;
		}

		// remove if far below field (safety)
		if(d.y > fieldRect.height + 200){
			d.el.remove();
			drops.splice(i,1);
		}
	}

	// update timer
	const remainingMs = Math.max(0, gameEndAt - Date.now());
	timerEl.textContent = formatTime(Math.ceil(remainingMs/1000));
	if(remainingMs <= 0){
		endGame();
		return;
	}

	animId = requestAnimationFrame(loop);
}

function pauseGame(){
	if(paused) return;
	paused = true;
	// compute remaining time
	remainingMsAtPause = Math.max(0, gameEndAt - Date.now());
	// stop timers and animation
	if(spawnTimer) { clearInterval(spawnTimer); spawnTimer = null; }
	if(animId) { cancelAnimationFrame(animId); animId = null; }
	pauseScreen.classList.remove('hidden');
	pauseButton.setAttribute('aria-pressed','true');
}

function resumeGame(){
	if(!paused) return;
	paused = false;
	// restore end time
	gameEndAt = Date.now() + remainingMsAtPause;
	// restart spawn and animation
	if(spawnTimer) clearInterval(spawnTimer);
	spawnTimer = setInterval(spawnDrop, DIFFICULTY_SETTINGS[currentDifficulty].spawnInterval);
	lastTime = null;
	animId = requestAnimationFrame(loop);
	pauseScreen.classList.add('hidden');
	pauseButton.setAttribute('aria-pressed','false');
}

function togglePause(){
	if(paused) resumeGame(); else pauseGame();
}

// Input handling
window.addEventListener('keydown', (e) => {
	if(e.key === 'ArrowLeft') keys.left = true;
	if(e.key === 'ArrowRight') keys.right = true;
	if(e.key === 'ArrowUp' || e.key === ' ') keys.up = true;
	if(e.key === 'p' || e.key === 'P') togglePause();
});
window.addEventListener('keyup', (e) => {
	if(e.key === 'ArrowLeft') keys.left = false;
	if(e.key === 'ArrowRight') keys.right = false;
	if(e.key === 'ArrowUp' || e.key === ' ') keys.up = false;
});

startButton.addEventListener('click', startGame);
restartButton.addEventListener('click', startGame);
endHomeButton.addEventListener('click', showStartScreen);
pauseButton.addEventListener('click', togglePause);
resumeButton.addEventListener('click', resumeGame);
pauseRestartButton.addEventListener('click', ()=>{ pauseScreen.classList.add('hidden'); startGame(); });
homeButton.addEventListener('click', ()=>{ pauseScreen.classList.add('hidden'); showStartScreen(); });
difficultyButtons.forEach(button => {
	button.addEventListener('click', () => setDifficulty(button.dataset.difficulty));
});

// Accessibility: allow Enter to start when focused
startButton.addEventListener('keyup', (e)=>{ if(e.key==='Enter') startGame(); });

// Keep clickable elements focusable
startButton.tabIndex = 0;
restartButton.tabIndex = 0;
difficultyButtons.forEach(button => { button.tabIndex = 0; });
setDifficulty(currentDifficulty);

