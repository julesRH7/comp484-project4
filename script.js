const TOTAL_ROUNDS = 5;
const MAP_CENTER = { lat: 34.2399669, lng: -118.5293260 };

//Array of campus locations with name, center coordinates, and bounding box for each location. The box can vary in size. Campus locations found via right clicking on exact building on Google Maps with no wiggle room, making for a tough test
const campusLocations = [ 
    { name: "Arbor Court", center: { lat: 34.238922140199506, lng: -118.5280609385853 }, bounds: { north: 34.24136050630872, south: 34.24094169280123, east: -118.52954181501644, west: -118.53011666185644 } },
    { name: "the Botanic Garden", center: { lat: 34.23886974104587, lng: -118.52691519234078}, bounds: { north: 34.23916567492949, south: 34.238601503383, east: -118.52645018424016, west: -118.52725670304227 } },
    { name: "Valera Hall", center: { lat: 34.23975841204759, lng: -118.5321278894719 }, bounds: { north: 34.24021073955293, south: 34.23928406599549, east: -118.5319221006352, west: -118.53233125726312 } },
    { name: "Cyprus Hall", center: { lat: 34.23637960201098, lng:-118.52969133965834}, bounds: { north: 34.23670985447474, south: 34.236032080045725, east: -118.52927620179597, west: -118.53008165331606 } },
    { name: "Matador Tennis Complex", center: { lat: 34.24416624902412, lng:-118.52403250004271 }, bounds: { north: 34.24467861371729, south: 34.243305899865426, east:-118.52347378916278, west:-118.52466253571578 } },
    { name: "The Orange Grove (left standing in 2026!)", center: { lat: 34.23651054874324, lng:-118.52601790472042 }, bounds: { north: 34.237307045313024, south: 34.23563373318968, east:-118.52469469748522, west:-118.52727853546303 } },
    { name: "Noski auditorium", center: { lat: 34.24223841202654, lng: -118.53128470510134 }, bounds: { north: 34.24237357698478, south: 34.24213189231712, east:-118.53113838532822, west:-118.53143476943536 } },
    { name: "Citrus Hall", center: { lat: 34.239033773081424, lng:-118.52795155142658 }, bounds: { north: 34.23912486703885, south: 34.238922140199506, east:-118.52795155142658, west:-118.52855818449437 } }
];

let map;
let currentRoundLocations = [];
let roundIndex = 0;
let correctAnswers = 0;
let incorrectAnswers = 0;
let gameOver = false;
let acceptingGuess = true;
let timerId;
//hours, minutes, seconds, milliseconds
let timer = [0, 0, 0, 0];
let roundOverlays = [];
let perfectScore = false;

//Google Maps script calls this function after the API has loaded. 
function initMap() {
    //disable dragging, scrolling, and zooming as instructions say   
    map = new google.maps.Map(document.getElementById("map"), {
        center: MAP_CENTER,
        zoom: 16,
        mapTypeId: "roadmap",
        disableDefaultUI: true,
        gestureHandling: "none",
        draggable: false,
        scrollwheel: false,
        disableDoubleClickZoom: true,
        clickableIcons: false,

        styles: [
            {
                featureType: "all",
                elementType: "labels",
                stylers: [{ visibility: "off" }]
            }
        ]
    });

    document.getElementById("new-game-button").addEventListener("click", startNewGame);
    map.addListener("dblclick", handleMapDoubleClick);
    startNewGame();
}

//create array of locations, shuffle them, and return new order for the round
function shuffledLocations() {
    //note that key was inputted at end campusLocations array
    let keyLocation = campusLocations[campusLocations.length - 1];
    let availableLocations = campusLocations.slice(0, -1);
    let locations = [];
    // pick five locations from the seven non-key locations, removing from available list as location is added.
    for (let i = 0; i < TOTAL_ROUNDS; i++) {
        const randomIndex = Math.floor(Math.random() * availableLocations.length);
        locations[i] = availableLocations.splice(randomIndex, 1)[0];
    }
    // put key Citrus Hall in one randomly chosen round.
    const keyIndex = Math.floor(Math.random() * TOTAL_ROUNDS);
    locations[keyIndex] = keyLocation;

    return locations;
}

//start game, but clear everything from previous round (functions do nothing if there wasn't a previous round)
function startNewGame() {
    currentRoundLocations = shuffledLocations();
    roundIndex = 0;
    correctAnswers = 0;
    incorrectAnswers = 0;
    gameOver = false;
    acceptingGuess = true;
    clearInterval(timerId);
    timer = [0, 0, 0, 0];
    document.getElementById("timer").textContent = "00:00:00";
    timerId = setInterval(updateTimer, 10);

    clearRoundOverlays();
    updateScoreboard();
    showCurrentQuestion();
}

//show questions, show text, update index for next question
function showCurrentQuestion() {
    document.getElementById("round-number").textContent = roundIndex + 1;
    document.getElementById("location-question").textContent =
        `Where is ${currentRoundLocations[roundIndex].name}?`;
    setFeedback("Double-click your guess on the map.", "");
}

function handleMapDoubleClick(event) {
    //if game is over (five guesses), no longer accept guesses
    if (gameOver || !acceptingGuess) return;
    acceptingGuess = false;

    const target = currentRoundLocations[roundIndex];
    const guess = event.latLng;
    //must be correct in all 4 cardinal directions (aka fit in box)
    const isCorrect = guess.lat() <= target.bounds.north
        && guess.lat() >= target.bounds.south
        && guess.lng() <= target.bounds.east
        && guess.lng() >= target.bounds.west;    

    if (isCorrect) correctAnswers += 1;
    else incorrectAnswers += 1;

    //show results of a double click (locations and if correct by calling isCorrect)
    showGuessMarker(event.latLng, isCorrect);
    showTargetArea(target.bounds, isCorrect);
    setFeedback(
        isCorrect
            ? "Correct!"
            : `Incorrect...`,
        isCorrect ? "correct" : "incorrect"
    );
    updateScoreboard();
    roundIndex += 1;

    //note: TOTAL_ROUNDS is permanently set to 5 in this example game, so the game always ends when roundIndex hits what would be a 6th question (index 5)
    if (roundIndex == TOTAL_ROUNDS) finishGame();
    //else accept guesses
    else setTimeout(() => {
        acceptingGuess = true;
        showCurrentQuestion();
    }, 1500);
}

//get map and bounds, create rectangle with color based on whether guess was correct, add to roundOverlays
function showTargetArea(bounds, wasCorrect) {
    const targetRectangle = new google.maps.Rectangle({
        map,
        bounds,
        fillColor: wasCorrect ? "#28a745" : "#e53935",
        fillOpacity: 0.35,
        strokeColor: wasCorrect ? "#14752c" : "#b71c1c",
        strokeOpacity: 0.9,
        strokeWeight: 3,
        clickable: false
    });
    roundOverlays.push(targetRectangle);
}

//create marker at guess position, with color based on whether guess was correct, add to roundOverlays
function showGuessMarker(position, wasCorrect) {
    //this function's google.maps.X is from an external library imported in index.html
    const guessMarker = new google.maps.Marker({
        map,
        position,
        title: wasCorrect ? "Your correct guess" : "Your guess",
        animation: google.maps.Animation.DROP,
        icon: {
            path: google.maps.SymbolPath.CIRCLE,
            scale: 8,
            fillColor: wasCorrect ? "#14752c" : "#b71c1c",
            fillOpacity: 1,
            strokeColor: "#ffffff",
            strokeWeight: 2
        }
    });
    roundOverlays.push(guessMarker);
}

function finishGame() {
    gameOver = true;
    acceptingGuess = false;
    clearInterval(timerId);

    const totalHundredths = timer[1] * 60 * 100 + timer[2] * 100 + timer[3];
    const score = `${correctAnswers}/${TOTAL_ROUNDS}`;
    //or 0 if no high score yet
    const oldHighScore = Number(localStorage.getItem("csunMapHighScore") || 0);
    const bestScore = Math.max(correctAnswers, oldHighScore);
    //calc time in minutes and seconds (and leading zeros if necessary)
    const elapsedTime = formatTime(totalHundredths);
    //add high score (only if newly set) to local storage
    if (correctAnswers > oldHighScore) {
        localStorage.setItem("csunMapHighScore", String(correctAnswers));
    }

    //round number to track when all rounds complete
    document.getElementById("round-number").textContent = TOTAL_ROUNDS;
    document.getElementById("high-score").textContent = `${bestScore}/${TOTAL_ROUNDS}`;
    document.getElementById("location-question").textContent = "Final score";
    perfectScore = correctAnswers == TOTAL_ROUNDS;
    setFeedback(
        perfectScore
        ? `Perfect score in ${elapsedTime}!`
        : `${score} correct in ${elapsedTime}. Click "Start New Game" to try again!`, "correct"
    );

    //confetti with set params according to imported library if perfect score
    if (perfectScore) {
    confetti({
        particleCount: 200,
        spread: 150,
        origin: { y: 0.6 }
    });
}
}

function clearRoundOverlays() {
    roundOverlays.forEach(overlay => overlay.setMap(null));
    roundOverlays = [];
}

function updateScoreboard() {
    document.getElementById("correct-score").textContent = correctAnswers;
    document.getElementById("incorrect-score").textContent = incorrectAnswers;
    //both correct and incorrect scores are updated, just in different areas, as well as high score from local storage (or 0 if none)
    document.getElementById("high-score").textContent = `${localStorage.getItem("csunMapHighScore") || 0}/5`;
}

//total seconds has to convert minutes and milliseconds into seconds. Add one to next unit when current unit reaches its max (100 for milliseconds, 60 for seconds and minutes)
function updateTimer() {
    timer[3] += 1;
    if (timer[3] >= 100) {
        timer[3] = 0;
        timer[2] += 1;
    }
    if (timer[2] >= 60) {
        timer[2] = 0;
        timer[1] += 1;
    }
    if (timer[1] >= 60) {
        timer[1] = 0;
        timer[0] += 1;
    }

    document.getElementById("timer").textContent =
        `${leadingZero(timer[1])}:${leadingZero(timer[2])}:${leadingZero(timer[3])}`;
}

function leadingZero(value) {
    return value <= 9 ? `0${value}` : String(value);
}

//format time in minutes and seconds, with leading zeros when needed at start. 6000 milliseconds in a minute, 100 milliseconds in a second
function formatTime(totalHundredths) {
    const minutes = Math.floor(totalHundredths / 6000);
    const seconds = Math.floor((totalHundredths % 6000) / 100);
    const hundredths = totalHundredths % 100;
    return `${leadingZero(minutes)}:${leadingZero(seconds)}:${leadingZero(hundredths)}`;
}    

function setFeedback(message, className) {
    const feedback = document.getElementById("feedback");
    feedback.textContent = message;
    feedback.className = `feedback ${className}`;
}

