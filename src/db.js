const { MongoClient } = require("mongodb");

const { MONGO_URI } = process.env;

const client = new MongoClient(MONGO_URI);

const db = client.db("noticiasweb_info");

const noticiasCollection = db.collection("noticias");
const periodicosCollection = db.collection("periodicos");
const ingestaErroresCollection = db.collection("ingesta_errores");

const initDb = async () => {
  await client.connect();

  await Promise.all([
    noticiasCollection.createIndexes([
      {
        key: { link: 1 },
        name: "idx_noticias_link_unique",
        unique: true,
      },
      {
        key: { periodicoId: 1 },
        name: "idx_noticias_periodicoId",
      },
      {
        key: { isoDate: -1 },
        name: "idx_noticias_isoDate_desc",
      },
      {
        key: {
          title: "text",
          content: "text",
          periodicoNombre: "text",
        },
        name: "idx_noticias_text_search",
      },
    ]),

    periodicosCollection.createIndexes([
      {
        key: { url: 1 },
        name: "idx_periodicos_url_unique",
        unique: true,
      },
      {
        key: { rss: 1 },
        name: "idx_periodicos_rss_sparse",
        sparse: true,
      },
    ]),

    ingestaErroresCollection.createIndexes([
      {
        key: { periodicoId: 1, createdAt: -1 },
        name: "idx_ingesta_errores_periodico_createdAt",
      },
      {
        key: { createdAt: -1 },
        name: "idx_ingesta_errores_createdAt",
      },
    ]),
  ]);
};

const seedPeriodicos = async () => {
  const json = require("./periodicos.json");

  const operations = json.map((periodico) => ({
    updateOne: {
      filter: { url: periodico.url },
      update: {
        $set: periodico,
      },
      upsert: true,
    },
  }));

  await periodicosCollection.bulkWrite(operations, {
    ordered: false,
  });
};

module.exports = {
  client,
  db,
  noticiasCollection,
  periodicosCollection,
  ingestaErroresCollection,
  initDb,
  seedPeriodicos,
};
