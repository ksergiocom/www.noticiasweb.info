require("dotenv").config();

const Parser = require("rss-parser");
const pLimit = require("p-limit").default;

const {
  client,
  initDb,
  periodicosCollection,
  noticiasCollection,
  ingestaErroresCollection,
} = require("./db");

const parser = new Parser({
  customFields: {
    item: [
      ["media:content", "mediaContent", { keepArray: true }],
      ["media:thumbnail", "mediaThumbnail", { keepArray: true }],
    ],
  },
});

const CONCURRENCY = 5;
const limit = pLimit(CONCURRENCY);

const normalizeError = (error) => {
  return {
    name: error.name,
    message:
      error.name === "AbortError" ? "Timeout descargando RSS" : error.message,
    stack: error.stack,
  };
};

const marcarIngestaOk = async (periodico, data = {}) => {
  const now = new Date();

  await periodicosCollection.updateOne(
    { _id: periodico._id },
    {
      $set: {
        lastIngestionOk: true,
        lastIngestionAt: now,
        lastIngestionError: null,
        lastIngestionStats: {
          items: data.items ?? 0,
          nuevas: data.nuevas ?? 0,
          existentes: data.existentes ?? 0,
        },
      },
    },
  );
};

const registrarErrorIngesta = async (periodico, error) => {
  const now = new Date();
  const normalizedError = normalizeError(error);

  const errorDoc = {
    periodicoId: periodico._id,
    periodicoNombre: periodico.nombre,
    periodicoUrl: periodico.url,
    periodicoRss: periodico.rss,

    errorName: normalizedError.name,
    errorMessage: normalizedError.message,
    errorStack: normalizedError.stack,

    createdAt: now,
  };

  await ingestaErroresCollection.insertOne(errorDoc);

  await periodicosCollection.updateOne(
    { _id: periodico._id },
    {
      $set: {
        lastIngestionOk: false,
        lastIngestionAt: now,
        lastIngestionError: {
          message: normalizedError.message,
          name: normalizedError.name,
          rss: periodico.rss,
          failedAt: now,
        },
      },
    },
  );
};

const parseRssWithTimeout = async (url, timeoutMs = 15000) => {
  const controller = new AbortController();

  const timeout = setTimeout(() => {
    controller.abort();
  }, timeoutMs);

  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent": "Mozilla/5.0 RSS Scraper noticiasweb.info",
        Accept: "application/rss+xml, application/xml, text/xml, */*",
      },
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status} ${response.statusText}`);
    }

    const xml = await response.text();

    return parser.parseString(xml);
  } finally {
    clearTimeout(timeout);
  }
};

const getImage = (item) => {
  // 1. Estándar RSS 2.0 (<enclosure url="...">)
  if (item.enclosure?.url) return item.enclosure.url;

  // 2. Estándar Media RSS (<media:content> y <media:thumbnail>)
  const media = item.mediaContent?.[0]?.$?.url || item.mediaThumbnail?.[0]?.$?.url;
  if (media) return media;

  // 3. Imagen incrustada en el cuerpo HTML (<img src="...">)
  const html = item["content:encoded"] || item.content || "";
  const match = html.match(/<img[^>]+src=["']([^"']+)["']/i);
  return match ? match[1] : null;
};

const scrapPeriodico = async (periodico) => {
  if (!periodico.rss) {
    const error = new Error("No tiene RSS válido");

    console.log(`${periodico.nombre}: No tiene RSS válido!`);

    await registrarErrorIngesta(periodico, error);

    return;
  }

  try {
    const feed = await parseRssWithTimeout(periodico.rss, 15000);
    const now = new Date();

    const operations = feed.items
      .filter((item) => item.link)
      .map((item) => ({
        updateOne: {
          filter: {
            link: item.link,
          },
          update: {
            $setOnInsert: {
              link: item.link,
              title: item.title,
              isoDate: item.isoDate ? new Date(item.isoDate) : null,
              content: item.content,
              image: getImage(item),

              periodicoId: periodico._id,
              periodicoNombre: periodico.nombre,
              periodicoUrl: periodico.url,
              periodicoLogo: periodico.logo,

              createdAt: now,
            },
          },
          upsert: true,
        },
      }));

    if (operations.length === 0) {
      const error = new Error("RSS sin noticias válidas");

      console.log(`${periodico.nombre}: No hay noticias válidas`);

      await registrarErrorIngesta(periodico, error);

      return;
    }

    const result = await noticiasCollection.bulkWrite(operations, {
      ordered: false,
    });

    const existentes = operations.length - result.upsertedCount;

    await marcarIngestaOk(periodico, {
      items: operations.length,
      nuevas: result.upsertedCount,
      existentes,
    });

    console.log(
      `${periodico.nombre}: ${operations.length} procesadas, ${result.upsertedCount} nuevas, ${existentes} ya existían`,
    );
  } catch (error) {
    console.log(`Error en ${periodico.nombre}:`);
    console.log(error.message);

    await registrarErrorIngesta(periodico, error);
  }
};



const scrap = async () => {
  try {
    await initDb();

    const periodicos = await periodicosCollection.find().toArray();

    console.log(`Total periódicos: ${periodicos.length}`);

    await Promise.all(
      periodicos.map((periodico) => limit(() => scrapPeriodico(periodico))),
    );

    console.log("Scraper terminado correctamente");
  } finally {
    await client.close(true);
    console.log("Conexión Mongo cerrada");
  }
};



scrap()
  .then(() => {
    process.exit(0);
  })
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
