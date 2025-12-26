import express from "express";
//import axios from "axios";
import bodyParser from "body-parser";
import pg from "pg";
import bcrypt from "bcrypt";
import session from "express-session";
import passport from "passport";
import { Strategy } from "passport-local";
import GoogleStrategy from "passport-google-oauth2";
import FacebookStrategy from "passport-facebook";
import env from "dotenv";
import multer from "multer";
import fs from "fs";
import path from "path";
import { fileURLToPath } from 'url';
import { dirname } from 'path';
import { readFile } from 'fs/promises';

const app = express();
const port = 3000;
const saltRounds = 12;
env.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);


const upload = multer({dest: "/uploads"});

app.use(session({
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: true,
    cookie: {
        maxAge: 1000 * 3600 * 4 // session lasts 4 hours
    }
}))

app.use(passport.initialize());
app.use(passport.session());

let user; // current user
let roommates; // list of all the user's roommates
let toDos; // list of all the user's and their roommates' to-dos
let events; // list of all the user's and their roommates' events
let bills; // list of all the user's and their roommates' bills

let matches; // list of all the user's matches

let allCities;

const db = new pg.Client({
    user: process.env.PG_USER,
    host: process.env.PG_HOST,
    database: process.env.PG_DATABASE,
    password: process.env.PG_PASSWORD,
    port: process.env.PG_PORT,
  });
  db.connect();

app.use(bodyParser.urlencoded({extended: true}));

app.use(express.static("public"));

app.get("/", async (req,res) => {
    if(allCities == null){
        allCities = await loadCities();
    }
    if(user){
        console.log("Current User: " + user.firstname);
    }
    //console.log(req.isAuthenticated())
    res.render("index.ejs", {loggedin: req.isAuthenticated()});
})


app.get("/setup", async (req, res) => { // needs fixing
    if(req.isAuthenticated()){
        const result = await db.query("SELECT * FROM users WHERE id = $1", [user.id]);
        user = result.rows[0];
        console.log(user);
        if(user.roommates_id){
            const roommates_result = await db.query("SELECT * FROM users WHERE roommates_id = $1 ORDER BY id ASC", [user.roommates_id]);
            roommates = roommates_result.rows;
            //console.log(roommates);
        } else {
            const matches_result = await db.query("SELECT matches.id, user_id_1, user_id_2, compatibility, match_date, receiver_id, comment, users.id AS other_user_id, users.firstname, users.lastname, users.pfp FROM matches JOIN users ON (users.id = user_id_1 OR users.id = user_id_2) WHERE (user_id_1 = $1 OR user_id_2 = $1) AND users.id != $1", [user.id]);
            matches = matches_result.rows;
            //console.log(matches);
        }
        if(user.location && user.age && user.gender){
            if(user.roommates_id){
                res.redirect("/roommates"); // needs fixing
            } else {
                res.redirect("/matches");
            }
        } else {
            res.render("info.ejs", {user: user}); 
        }
    } else {
      res.redirect("/?notLoggedIn=true");
    }
})

app.post("/setup", upload.single("pfp"), async (req, res) => {
    if(req.isAuthenticated()){
        const filePath = req.file.path;
        console.log(req.body);
        await db.query("UPDATE users SET pfp = $1, firstname = $2, lastname = $3, age = $4, gender = $5, phone_number = $6, university = $7, major = $8, location = $9, rent = $10, hobbies = $11, description = $12, smoker = $13, pet_owner = $14, cleanliness = $15, roommates_gender = $16, roommates_pet_owner = $17, roommates_cleanliness = $18 WHERE id = $19", [fs.readFileSync(filePath), req.body.firstname, req.body.lastname, parseInt(req.body.age), req.body.gender.charAt(0).toUpperCase(), parseInt(req.body.phone_number), req.body.university, req.body.major, req.body.location, req.body.rent?parseInt(req.body.rent):null, req.body.hobbies, req.body.description, req.body.smoker?req.body.smoker=="smoker":null, req.body.pet_owner?req.body.pet_owner=="yes":null, req.body.cleanliness?req.body.cleanliness.charAt(0).toUpperCase():null, req.body.roommates_gender.charAt(0).toUpperCase(), req.body.roommates_pet_owner?req.body.roommates_pet_owner=="yes":null, req.body.roommates_cleanliness?req.body.roommates_cleanliness.charAt(0).toUpperCase():null, user.id])
        fs.unlinkSync(filePath);
        user = (await db.query("SELECT * FROM users WHERE id = $1", [user.id])).rows[0];
        findMatches(user);
        res.redirect("/profile");
    } else {
        res.redirect("/?login_msg=Please%20log%20in%20to%20continue");
    }
})

app.get("/profile", async (req, res) => {
    if(req.isAuthenticated()){
        try {
            const pfp = user.pfp;
            let base64Image = null;
            if (pfp) {
            base64Image = `data:image/png;base64,${pfp.toString("base64")}`; // or image/jpeg depending on the format
            }
            res.render("profile.ejs", {user: user, pfp: base64Image});
        } catch (err) {
            console.error("Error retrieving image:", err);
            res.status(500).send("Server error");
        }
    } else {
        res.redirect("/?login_msg=Please%20log%20in%20to%20continue");
    }
})

app.post("/profile", upload.single("pfp"), async (req, res) => {
    if(req.isAuthenticated()){
        const fields = [];
        const values = [];
        let index = 1;
        if (req.file) {
            const pfpBuffer = fs.readFileSync(req.file.path);
            fields.push("pfp = $" + index);
            values.push(pfpBuffer);
            index++;
            fs.unlinkSync(req.file.path); // Delete after reading
        }
        const addField = (column, value) => {
            if (value !== undefined && value !== null && value !== "") {
            fields.push(`${column} = $${index}`);
            values.push(value);
            index++;
            }
        };
        addField("firstname", req.body.firstname);
        addField("lastname", req.body.lastname);
        addField("gender", req.body.gender ? req.body.gender.charAt(0).toUpperCase() : null);
        addField("age", req.body.age ? parseInt(req.body.age) : null);
        addField("rent", req.body.rent ? parseInt(req.body.rent) : null);
        addField("location", req.body.location);
        addField("phone_number", req.body.phone_number ? parseInt(req.body.phone_number) : null);
        addField("university", req.body.university);
        addField("major", req.body.major);
        addField("hobbies", req.body.hobbies);
        addField("description", req.body.description);
        if (req.body.smoker) {
            addField("smoker", req.body.smoker === "smoker");
        }
        if (req.body.pet_owner) {
            addField("pet_owner", req.body.pet_owner === "yes");
        }
        if (req.body.cleanliness) {
            const level = req.body.cleanliness.charAt(0).toUpperCase(); // H/M/L
            addField("cleanliness", level);
        }
        if (req.body.roommates_pet_owner) {
            addField("roommates_pet_owner", req.body.roommates_pet_owner === "yes");
        }
        if (req.body.roommates_cleanliness) {
            const level = req.body.roommates_cleanliness.charAt(0).toUpperCase(); // H/M/L
            addField("roommates_cleanliness", level);
        }
        addField("roommates_gender", req.body.roommates_gender ? req.body.roommates_gender.charAt(0).toUpperCase() : null);
        if (fields.length > 0) {
            const query = `UPDATE users SET ${fields.join(", ")} WHERE id = $${index}`;
            values.push(user.id);
            try {
                await db.query(query, values);
            } catch (err) {
                console.error("Error updating profile:", err);
                return res.status(500).send("Error updating profile.");
            }
        }
        user = (await db.query("SELECT * FROM users WHERE id = $1", [user.id])).rows[0];
        findMatches(user);
        res.redirect("/profile");
    } else {
        res.redirect("/?login_msg=Please%20log%20in%20to%20continue");
    }
})

app.post("/profile/delete", async (req, res) => {
    if(req.isAuthenticated()){
        await db.query("DELETE FROM users WHERE id = $1", [user.id]);
        res.redirect("/logout");
    } else {
            res.redirect("/?login_msg=Please%20log%20in%20to%20continue");
    }
})

function haversineDistance(coord1, coord2) {
    const toRad = (value) => (value * Math.PI) / 180;
  
    const R = 6371; // Earth's radius in km
    const lat1 = toRad(coord1.lat);
    const lat2 = toRad(coord2.lat);
    const deltaLat = lat2 - lat1;
    const deltaLon = toRad(coord2.lon - coord1.lon);
  
    const a = Math.sin(deltaLat / 2) ** 2 +
              Math.cos(lat1) * Math.cos(lat2) *
              Math.sin(deltaLon / 2) ** 2;
  
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c; // Distance in kilometers
}

function getCityCoordinates(cityName) {
    return allCities.find(city => 
      `${city.city}, ${city.country}`.toLowerCase() === cityName.toLowerCase()
    );
}

async function loadCities() {
    try {
      const filePath = path.join(__dirname, 'public', 'data', 'lebanon_cities.json');
      const data = await readFile(filePath, 'utf-8');
      const allCities = JSON.parse(data);
      return allCities;
    } catch (err) {
      console.error('Failed to load cities:', err);
      return [];
    }
}

async function findMatches(user){ 
    let conditions = [`rent BETWEEN $1 AND $2`, `id != $3`, `roommates_id is NULL`];
    let values = [user.rent - 200, user.rent + 200, user.id];
    let idx = values.length + 1;
    
    function addFlexibleCondition(field, columnName) {
      if (user[field] !== null && user[field] !== undefined) {
        conditions.push(`(${columnName} = $${idx} OR ${columnName} IS NULL)`);
        values.push(user[field]);
        idx++;
      }
    }
    
    addFlexibleCondition("smoker", "smoker");
    addFlexibleCondition("pet_owner", "roommates_pet_owner");
    addFlexibleCondition("roommates_pet_owner", "pet_owner");
    addFlexibleCondition("gender", "gender");
    addFlexibleCondition("roommates_gender", "roommates_gender");
    
    let query = `SELECT * FROM users WHERE ${conditions.join(" AND ")}`;
    let finalMatches = await db.query(query, values);
    //console.log(finalMatches.rows);
    let compatibility;
    for(let i = 0; i < finalMatches.rowCount; i++){
        const other_user = finalMatches.rows[i];
        console.log(other_user);
        compatibility = getCompatibility(user, other_user);
        //console.log("Compatibility: " + compatibility);
        let result = await db.query("SELECT * FROM matches WHERE user_id_1 = $1 AND user_id_2 = $2 OR user_id_1 = $2 AND user_id_2 = $1", [user.id, other_user.id]);
        //console.log(result.rows);
        if(result.rowCount == 0){
            await db.query("INSERT INTO matches (user_id_1, user_id_2, compatibility) VALUES ($1, $2, $3)", [user.id, other_user.id, compatibility]);
        } else {
            if(result.rows[0].compatibility != compatibility){
                //console.log("update");
                await db.query("UPDATE matches SET compatibility = $1, match_date = NOW() WHERE matches.id = $2", [compatibility, result.rows[0].id]);
            }
        }
    };
    matches = (await db.query("SELECT matches.id, user_id_1, user_id_2, compatibility, match_date, users.id AS other_user_id, users.firstname, users.lastname, users.pfp FROM matches JOIN users ON (users.id = user_id_1 OR users.id = user_id_2) WHERE (user_id_1 = $1 OR user_id_2 = $1) AND users.id != $1", [user.id])).rows;
    //console.log(matches);
}

function getCompatibility(user1, user2){
    let ageScore = getAgeScore(user1.age, user2.age, 10); // maximum age difference is 10 years
    //console.log("age: " + ageScore);
    let distanceScore = getDistanceScore(haversineDistance(getCityCoordinates(user1.location), getCityCoordinates(user2.location)), 10); // maximum distance is 10 km
    //console.log("distance: " + distanceScore);
    let cleanlinessScore1 = getCleanlinessScore(user1.cleanliness, user2.roommates_cleanliness, 2);
    //console.log("cleanliness1: " + cleanlinessScore1);
    let cleanlinessScore2 = getCleanlinessScore(user1.roommates_cleanliness, user2.cleanliness, 2);
    //console.log("cleanliness2: " + cleanlinessScore2);
    // add more
    let weights = {age: 30, distance: 30, cleanliness: 40};
    return ageScore * weights.age + distanceScore * weights.distance + cleanlinessScore1 * weights.cleanliness / 2 + cleanlinessScore2 * weights.cleanliness / 2; 
}

function getAgeScore(age1, age2, maxDiff){
    return 1 - Math.min(Math.abs(age1 - age2), maxDiff) / maxDiff;
}

function getDistanceScore(distance, maxDistance) {
    return 1 - Math.min(distance, maxDistance) / maxDistance;
  }

function getCleanlinessScore(level1, level2, maxDiff) {
    if(level1 == null || level2 == null){
        return 0.5;
    }
    let intLevel1;
    if(level1 == "H"){
        intLevel1 = 3;
    } else if(level1 == "M"){
        intLevel1 = 2;
    } else {
        intLevel1 = 1;
    }
    let intLevel2;
    if(level2 == "H"){
        intLevel2 = 3;
    } else if(level2 == "M"){
        intLevel2 = 2;
    } else {
        intLevel2 = 1;
    }
    return 1 - Math.abs(intLevel1 - intLevel2) / maxDiff;
}


app.get("/matches", (req, res) => {
    if(req.isAuthenticated()){
        //console.log(matches);
        try {
            let base64Image = null;
            let pfps = [];
            matches.forEach(match => {
                if(match.pfp){
                    base64Image = `data:image/png;base64,${match.pfp.toString("base64")}`;
                } else {
                    base64Image = null;
                }
                pfps.push(base64Image);
            })
            res.render("history.ejs", {user: user, matches: matches, pfps: pfps});
        } catch (err) {
            console.error("Error retrieving image:", err);
            res.status(500).send("Server error");
        }
    } else {
        res.redirect("/?login_msg=Please%20log%20in%20to%20continue");
    }
})

app.post("/send-request", async (req, res) => {
    // console.log(req.body);
    await db.query("UPDATE matches SET sender_id = $1, receiver_id = $2, comment = $3 WHERE (user_id_1 = $1 AND user_id_2 = $2) OR (user_id_1 = $2 AND user_id_2 = $1)", [user.id, req.body.receiver_id, req.body.comment]);
    const matches_result = await db.query("SELECT matches.id, user_id_1, user_id_2, compatibility, match_date, receiver_id, comment, users.id AS other_user_id, users.firstname, users.lastname, users.pfp FROM matches JOIN users ON (users.id = user_id_1 OR users.id = user_id_2) WHERE (user_id_1 = $1 OR user_id_2 = $1) AND users.id != $1", [user.id]);
    matches = matches_result.rows;
    res.redirect("/matches")
})

app.get("/requests", (req, res) => {
    let base64Image = null;
    let pfps = [];
    matches.forEach(match => {
        if(match.pfp){
        base64Image = `data:image/png;base64,${match.pfp.toString("base64")}`;
        } else {
        base64Image = null;
        }
        pfps.push(base64Image);
    });
    res.render("requests.ejs", {matches: matches, user: user, pfps: pfps});
})

app.post("/accept-request", async (req, res) => {
    const result = await db.query("UPDATE matches SET status = $1 WHERE id = $2 RETURNING sender_id", ["accepted", req.body.match_id]);
    const new_roommate_id = result.rows[0].sender_id;
    await db.query("DELETE FROM matches WHERE (user_id_1 = $1 OR user_id_2 = $1 OR user_id_1 = $2 OR user_id_2 = $1) AND (status != $3)", [user.id, new_roommate_id, "accepted"]);
    const new_roommates = await db.query("INSERT INTO roommates DEFAULT VALUES RETURNING id");
    const new_roommates_id = new_roommates.rows[0].id;
    await db.query("UPDATE users SET roommates_id = $1 WHERE id = $2 OR id = $3",[new_roommates_id, user.id, new_roommate_id]);
    user.roommates_id = new_roommates_id;
    const roommates_result = await db.query("SELECT * FROM users WHERE roommates_id = $1 ORDER BY id ASC", [user.roommates_id]);
    roommates = roommates_result.rows;
    res.redirect("/roommates");
})

app.post("/user", async (req, res) => {
    console.log(req.body.other_user_id);
    const other_user = (await db.query("SELECT * FROM users where users.id = $1", [req.body.other_user_id])).rows[0];
    console.log(other_user);
    res.render("user.ejs", {user: other_user, current_user: user});
})
  

app.get("/about", (req, res) => {
    res.render("about.ejs");
})

app.get("/terms", (req, res) => {
    res.render("terms.ejs");
})

app.post("/sign-up", async (req, res) => {
    const name = req.body.name;
    const email = req.body.email;
    const password = req.body.password;
    try {
        const checkResult = await db.query("SELECT * FROM users WHERE email = $1", [email]);
        if(checkResult.rowCount != 0){
            console.log("email already exists");
            res.redirect('/?signup_msg=Email%20already%20exists');
        } else {
            bcrypt.hash(password, saltRounds, async (err, hash) => {
                if(err) {
                    console.log("error while hashing");
                } else {
                    const result = await db.query("INSERT INTO users (firstname, email, password) VALUES ($1, $2, $3) RETURNING *", [name, email, hash]);
                    user = result.rows[0];
                    req.login(user, (err) => {
                        if(err){
                            console.log(err);
                        }
                        res.redirect("/setup");
                    });
                }
            })
        }
    } catch (error) {
        console.log("error");
    }
})

app.post("/login", passport.authenticate("local", {
        successRedirect: "/setup",
        failureRedirect: "/?login_msg=Invalid%20credentials"
}))

app.get("/auth/google", passport.authenticate("google", {
    scope: ["profile", "email"],
}))
  
app.get("/auth/google/roommates", passport.authenticate("google",{
    successRedirect: "/setup", // needs to be changed
    failureRedirect: "/?login_msg=Failed%20to%20log%20in"
}))

app.get("/auth/facebook", passport.authenticate("facebook", { 
    scope: ["email"]
}))

app.get("/auth/facebook/callback", passport.authenticate("facebook", {
        successRedirect: "/setup", // needs to be changed
        failureRedirect: "/?login_msg=Failed%20to%20log%20in"
}))

app.get("/logout", (req, res) => {
    req.logout((err) => {
        if(err){
            console.log(err);
        }
        req.session.destroy(() => {
            console.log("Logged out succesfully");
            user = null;
            res.redirect("/");
        })
    })
})

app.get("/roommates", (req,res) => {
    if(req.isAuthenticated() && user.roommates_id){
        let base64Image = null;
        let pfps = [];
        roommates.forEach(roommate => {
            if(roommate.pfp){
                base64Image = `data:image/png;base64,${roommate.pfp.toString("base64")}`;
            } else {
                base64Image = null;
            }
            pfps.push(base64Image);
        })
        res.render("roommates.ejs", {roommates: roommates, user: user, pfps: pfps});
    } else if(!req.isAuthenticated()){
        res.redirect("/?login_msg=Please%20log%20in%20to%20continue");
    } else {
        res.redirect("/matches"); // go to find roommates
    }
})

app.post("/next-step", (req,res) => {
    if(req.isAuthenticated()){
        console.log(req.body);      // needs to be added to database
        res.render("info.ejs");    //needs to be changed to next steps page
    } else {
        res.redirect("/?login_msg=Please%20log%20in%20to%20continue");
    }
})

app.get("/to-do-list", async (req,res) => { // add frontend if no to-dos 
    if(req.isAuthenticated() && user.roommates_id){
        const todos_result = await db.query("SELECT completed, TO_CHAR(due_date, 'YYYY-MM-DD') AS formatted_date, title, todos.id AS todos_id, users.id, users.firstname FROM todos JOIN users ON users.id = user_id WHERE users.roommates_id = $1 ORDER BY todos.id ASC", [user.roommates_id]);
        toDos = todos_result.rows;
        //console.log(toDos);
        res.render("to_do_list.ejs", {roommates: roommates, toDos: toDos});
    } else if(!req.isAuthenticated()){
        res.redirect("/?login_msg=Please%20log%20in%20to%20continue");
    } else {
        res.redirect("/matches"); // go to find roommates
    }
})

app.post("/to-do-list", async (req,res) => { 
    if(req.isAuthenticated() && user.roommates_id){
        await db.query("INSERT INTO todos (completed, due_date, title, user_id) VALUES ($1, $2, $3, $4)", [req.body.completed === "Completed", req.body.due_date, req.body.title, req.body.user_id])
        const todos_result = await db.query("SELECT completed, TO_CHAR(due_date, 'YYYY-MM-DD') AS formatted_date, title, todos.id AS todos_id, users.id ,users.firstname FROM todos JOIN users ON users.id = user_id WHERE users.roommates_id = $1 ORDER BY todos.id ASC", [user.roommates_id]);
        toDos = todos_result.rows;
        //console.log(toDos);
        res.render("to_do_list.ejs", {roommates: roommates, toDos: toDos});
    } else if(!req.isAuthenticated()){
        res.redirect("/?login_msg=Please%20log%20in%20to%20continue");
    } else {
        res.redirect("/matches"); // change to find roommates
    }
})

app.post("/to-do-list/complete", async (req, res) => {
    if(req.isAuthenticated() && user.roommates_id){
        const toDo_id = req.body.toDo_id;
        await db.query("UPDATE todos SET completed = true WHERE id = $1", [toDo_id]);
        res.redirect("/to-do-list");
    } else if(!req.isAuthenticated()){
        res.redirect("/?login_msg=Please%20log%20in%20to%20continue");
    } else {
        res.redirect("/matches"); // change tofind roommates
    }
})

app.post("/to-do-list/edit", async (req, res) => { // fix edit (add hidden input and remove if already available)
    if(req.isAuthenticated() && user.roommates_id){
        //console.log(req.body);
        await db.query("UPDATE todos SET title = $2, due_date = $3, user_id = $4, completed = $5 WHERE id = $1", [req.body.toDo_id, req.body.title, req.body.due_date, req.body.user_id, req.body.completed === "Completed"]);
        res.redirect("/to-do-list");
    } else if(!req.isAuthenticated()){
        res.redirect("/?login_msg=Please%20log%20in%20to%20continue");
    } else {
        res.redirect("/matches"); // fix to find roommates
    }
})

app.post("/to-do-list/delete", async (req, res) => {
    if(req.isAuthenticated() && user.roommates_id){
        const toDo_id = req.body.toDo_id;
        await db.query("DELETE FROM todos WHERE id = $1", [toDo_id]);
        res.redirect("/to-do-list");
    } else if(!req.isAuthenticated()){
        res.redirect("/?login_msg=Please%20log%20in%20to%20continue");
    } else {
        res.redirect("/matches"); // fix to find roommates
    }
})


app.get("/events", async (req,res) => { // add frontend if no event 
    if(req.isAuthenticated() && user.roommates_id){
        const events_result = await db.query("SELECT personal, TO_CHAR(date_and_time, 'YYYY-MM-DD') AS date, TO_CHAR(date_and_time, 'HH12:MI AM') AS time, title, events.location, events.id AS events_id, users.id, users.firstname FROM events JOIN users ON users.id = user_id WHERE users.roommates_id = $1 ORDER BY events.id ASC", [user.roommates_id]);
        events = events_result.rows;
        //console.log(events);
        res.render("calendar.ejs", {roommates: roommates, events: events});
    } else if(!req.isAuthenticated()){
        res.redirect("/?login_msg=Please%20log%20in%20to%20continue");
    } else {
        res.redirect("/matches"); // fix to find roommates
    }
})

app.post("/events", async (req,res) => {
    if(req.isAuthenticated() && user.roommates_id){
        await db.query("INSERT INTO events (personal, date_and_time, title, user_id, location) VALUES ($1, $2, $3, $4, $5)", [req.body.personal === "personal", req.body.date + " " + req.body.time, req.body.title, user.id, req.body.location])
        const events_result = await db.query("SELECT personal, TO_CHAR(date_and_time, 'YYYY-MM-DD') AS date, TO_CHAR(date_and_time, 'HH12:MI AM') AS time, title, events.location, events.id AS events_id, users.id, users.firstname FROM events JOIN users ON users.id = user_id WHERE users.roommates_id = $1 ORDER BY events.id ASC", [user.roommates_id]);
        events = events_result.rows;
        //console.log(events);
        res.render("calendar.ejs", {roommates: roommates, events: events});
    } else if(!req.isAuthenticated()){
        res.redirect("/?login_msg=Please%20log%20in%20to%20continue");
    } else {
        res.redirect("/matches"); // fix to find roommates
    }
})

app.post("/events/edit", async (req, res) => { // fix edit (add hidden input and remove if already available)
    if(req.isAuthenticated() && user.roommates_id){
        await db.query("UPDATE events SET date_and_time = $1, title = $2, user_id = $3, location = $4 WHERE id = $5", [req.body.date + " " + req.body.time, req.body.title, user.id, req.body.location, req.body.id]);
        res.redirect("/events");
    } else if(!req.isAuthenticated()){
        res.redirect("/?login_msg=Please%20log%20in%20to%20continue");
    } else {
        res.redirect("/matches"); // fix to find rooomates
    }

})

app.post("/events/delete", async (req, res) => {
    if(req.isAuthenticated() && user.roommates_id){
        const event_id = req.body.id;
        await db.query("DELETE FROM events WHERE id = $1", [event_id]);
        res.redirect("/events");
    } else if(!req.isAuthenticated()){
        res.redirect("/?login_msg=Please%20log%20in%20to%20continue");
    } else {
        res.redirect("/matches"); // fix to find roommates
    }
})


app.get("/bills", async (req,res) => { // add frontend if no bill 
    if(req.isAuthenticated() && user.roommates_id){
        await db.query("DELETE FROM bills WHERE EXTRACT(MONTH FROM due_date) <= EXTRACT(MONTH FROM CURRENT_DATE) + 1 AND  EXTRACT(YEAR FROM due_date) <= EXTRACT(YEAR FROM CURRENT_DATE) - 1 AND user_id IN (SELECT id FROM users WHERE roommates_id = $1)", [user.roommates_id]);
        const bills_result = await db.query("SELECT paid, TO_CHAR(due_date, 'YYYY-MM-DD') AS due_date, title, amount, bills.id AS bills_id, users.id, users.firstname FROM bills JOIN users ON users.id = user_id WHERE users.roommates_id = $1 ORDER BY bills.id ASC", [user.roommates_id]);
        bills = bills_result.rows;
        //console.log(bills);
        res.render("bills.ejs", {roommates: roommates, bills: bills});
    } else if(!req.isAuthenticated()){
        res.redirect("/?login_msg=Please%20log%20in%20to%20continue");
    } else {
        res.redirect("/matches"); // fix to find roommates;
    }
})

app.post("/bills", async (req,res) => {
    if(req.isAuthenticated() && user.roommates_id){
        await db.query("INSERT INTO bills (paid, due_date, title, user_id, amount) VALUES ($1, $2, $3, $4, $5)", [req.body.paid === "paid", req.body.due_date, req.body.title, req.body.user_id, req.body.amount])
        const bills_result = await db.query("SELECT paid, TO_CHAR(due_date, 'YYYY-MM-DD') AS due_date, title, amount, bills.id AS bills_id, users.id, users.firstname FROM bills JOIN users ON users.id = user_id WHERE users.roommates_id = $1 ORDER BY bills.id ASC", [user.roommates_id]);
        bills = bills_result.rows;
        //console.log(bills);
        res.render("finance.ejs", {roommates: roommates, bills: bills});
    } else if(!req.isAuthenticated()){
        res.redirect("/?login_msg=Please%20log%20in%20to%20continue");
    } else {
        res.redirect("/matches"); // fix to find roommates
    }
})

app.post("/bills/edit", async (req, res) => { // fix edit (add hidden input and remove if already available)
    if(req.isAuthenticated() && user.roommates_id){
        await db.query("UPDATE bills SET due_date = $1, title = $2, user_id = $3, amount = $4 WHERE id = $5", [req.body.due_date, req.body.title, req.body.user_id, req.body.amount, req.body.bills_id]);
        res.redirect("/bills");
    } else if(!req.isAuthenticated()){
        res.redirect("/?login_msg=Please%20log%20in%20to%20continue");
    } else {
        res.redirect("/matches"); // fix to find roommates
    }
})

app.post("/bills/delete", async (req, res) => {
    if(req.isAuthenticated() && user.roommates_id){
        const bill_id = req.body.bills_id;
        await db.query("DELETE FROM bills WHERE id = $1", [bill_id]);
        res.redirect("/bills");
    } else if(!req.isAuthenticated()){
        res.redirect("/?login_msg=Please%20log%20in%20to%20continue");
    } else {
        res.redirect("/matches"); // fix to find roommates
    }
})

app.post("/bills/paid", async (req, res) => {
    if(req.isAuthenticated() && user.roommates_id){
        const bill_id = req.body.bills_id;
        await db.query("UPDATE bills SET paid = NOT paid WHERE id = $1", [bill_id]);
        res.redirect("/bills");
    } else if(!req.isAuthenticated()){
        res.redirect("/?login_msg=Please%20log%20in%20to%20continue");
    } else {
        res.redirect("/matches"); // fix to find roommates
    }
})



passport.use("local", new Strategy({ usernameField: "email", passwordField: "password" }, async function verify(email, password, cb) {
    try {
        //console.log("Login attempt for:", email);
        const checkResult = await db.query("SELECT * FROM users WHERE email = $1", [email]);
        if(checkResult.rowCount != 0){
            user = checkResult.rows[0];
            //console.log("User found:", user);
            const storedPassword = user.password;
            bcrypt.compare(password, storedPassword, (err, result) => {
                if(err){
                    //console.log("Error comparing passwords:", err);
                    return cb(err);
                } else {
                    if(result){
                        //console.log("Password match successful.");
                        return cb(null, user);
                    } else {
                        //console.log("Password does not match.");
                        return cb(null, false);
                    }
                }
            })
        } else {
            //console.log("User not found in database.");
            return cb(null, false, "User not found");
        }
    } catch (error) {
        //console.log("Error in passport verification:", error);
        return cb(error);
    }
}))

passport.use("google", new GoogleStrategy({
    clientID: process.env.GOOGLE_CLIENT_ID,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    callbackURL: "http://localhost:3000/auth/google/roommates",
    userProfileURL: "https://www.googleapis.com/oauth2/v3/userinfo"
}, async (accessToken, refreshToken, profile, cb) => {
    //console.log(profile)
    try {
      const result = await db.query("SELECT * FROM users WHERE email = $1", [profile.email])
      if(result.rowCount === 0){
        const newUser = await db.query("INSERT INTO users (email, password, firstname, lastname) VALUES ($1, $2, $3, $4) RETURNING *", [profile.email, "google", profile.given_name, profile.family_name]);
        user = newUser.rows[0];
        return cb(null, user);
      } else {
        user = result.rows[0];
        return cb(null, user);
      }
    } catch (error) {
      return cb(error);
    }
}))

passport.use("facebook", new FacebookStrategy({
    clientID: process.env.FACEBOOK_APP_ID,
    clientSecret: process.env.FACEBOOK_APP_SECRET,
    callbackURL: "http://localhost:3000/auth/facebook/callback",
    profileFields: ["id", "emails", "name"]
}, async (accessToken, refreshToken, profile, cb) => {
    //console.log(profile)
    try {
      const result = await db.query("SELECT * FROM users WHERE email = $1", [profile.emails[0].value])
      //console.log(result);
      if(result.rowCount === 0){
        const newUser = await db.query("INSERT INTO users (email, password, firstname, lastname) VALUES ($1, $2, $3, $4) RETURNING *", [profile.emails[0].value, "facebook", profile.name.givenName, profile.name.familyName]);
        user = newUser.rows[0];
        return cb(null, user);
      } else {
        user = result.rows[0];
        return cb(null, user);
      }
    } catch (error) {
      return cb(error);
    }
}))

passport.serializeUser((user, cb) => {
    cb(null, user);
});

passport.deserializeUser((user, cb) => {
    cb(null, user);
});

app.listen(port, () => {
    console.log("Listening on port " + port);
})