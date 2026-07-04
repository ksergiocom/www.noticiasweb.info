const { Router } = require("express");
const { ObjectId } = require("mongodb");
const { periodicosCollection, noticiasCollection } = require("./db");

const router = Router();

const toObjectIds = (ids) => {
  return ids
    .filter((id) => ObjectId.isValid(id))
    .map((id) => new ObjectId(id));
};

router.get("/", async (req, res) => {
  const periodicos = await periodicosCollection.find().toArray();

  const noticias = await noticiasCollection
    .aggregate([
      {
        $sort: {
          isoDate: -1,
        },
      },
      {
        $limit: 20,
      },
      {
        $lookup: {
          from: "periodicos",
          localField: "periodicoId",
          foreignField: "_id",
          as: "periodico",
        },
      },
      {
        $unwind: {
          path: "$periodico",
          preserveNullAndEmptyArrays: true,
        },
      },
    ])
    .toArray();

  res.render("index", { periodicos, noticias });
});

router.post("/noticias/buscar", async (req, res) => {
  try {
    const {
      page = 1,
      limit = 20,
      periodicosIds = null,
      textoBuscado = "",
    } = req.body;

    const pageNumber = Math.max(Number(page), 1);
    const limitNumber = Math.min(Math.max(Number(limit), 1), 100);
    const skip = (pageNumber - 1) * limitNumber;

    const filter = {};

    if (Array.isArray(periodicosIds) && periodicosIds.length > 0) {
      const objectIds = toObjectIds(periodicosIds);

      if (objectIds.length > 0) {
        filter.periodicoId = {
          $in: objectIds,
        };
      }
    }

    const texto = String(textoBuscado).trim();

    if (texto) {
      filter.$text = {
        $search: texto,
      };
    }

    const pipeline = [];

    if (Object.keys(filter).length > 0) {
      pipeline.push({
        $match: filter,
      });
    }

    if (texto) {
      pipeline.push(
        {
          $addFields: {
            score: {
              $meta: "textScore",
            },
          },
        },
        {
          $sort: {
            score: {
              $meta: "textScore",
            },
            isoDate: -1,
          },
        },
      );
    } else {
      pipeline.push({
        $sort: {
          isoDate: -1,
        },
      });
    }

    pipeline.push(
      {
        $skip: skip,
      },
      {
        $limit: limitNumber,
      },
      {
        $lookup: {
          from: "periodicos",
          localField: "periodicoId",
          foreignField: "_id",
          as: "periodico",
        },
      },
      {
        $unwind: {
          path: "$periodico",
          preserveNullAndEmptyArrays: true,
        },
      },
    );

    const [noticias, total] = await Promise.all([
      noticiasCollection.aggregate(pipeline).toArray(),
      noticiasCollection.countDocuments(filter),
    ]);

    res.json({
      data: noticias,
      pagination: {
        page: pageNumber,
        limit: limitNumber,
        total,
        totalPages: Math.ceil(total / limitNumber),
        hasNextPage: pageNumber * limitNumber < total,
      },
    });
  } catch (error) {
    console.error(error);

    res.status(500).json({
      message: "Error obteniendo noticias",
    });
  }
});

router.all('/{*splat}', (req, res) => {
  res.redirect('/');
});

module.exports = {
  router,
};