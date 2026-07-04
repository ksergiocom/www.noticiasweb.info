require("dotenv").config();
const periodicosJson = require("./periodicos.json");

const express = require("express");
const helmet = require('helmet')
const { seedPeriodicos, initDb } = require("./db");
const { router } = require("./router");

const { PORT } = process.env;

const app = express();

app.set("view engine", "pug");
app.set("views", __dirname + "/views");

app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        imgSrc: [
          "'self'",
          "data:",
          "https://upload.wikimedia.org",
        ],
      },
    },
  })
);
app.use(express.static(__dirname + "/public"));
app.use(express.json());

app.use(router);

app.listen(PORT, async () => {
  await initDb();

  await seedPeriodicos();

  console.log("http://localhost:" + PORT);
});
