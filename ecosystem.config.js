module.exports = {
    apps: [
        {
            name: "noticiasweb-server",
            script: "src/index.js",
            cwd: "/home/sergio/www.noticiasweb.info",

            // servidor web (Express)
            instances: 1,
            exec_mode: "fork",

            env: {
                NODE_ENV: "production",
                PORT: 3001,
                MONGO_URI: "mongodb://localhost:27017/noticiasweb"
            }
        },

        {
            name: "noticiasweb-scraper",
            script: "src/scraper.js",
            cwd: "/home/sergio/www.noticiasweb.info",

            // corre cada 15 minutos
            cron_restart: "*/15 * * * *",

            watch: false,
            autorestart: false,

            env: {
                NODE_ENV: "production",
                MONGO_URI: "mongodb://localhost:27017/noticiasweb"
            }
        }
    ]
};