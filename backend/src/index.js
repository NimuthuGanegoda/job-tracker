const app = require("./app");
const logger = require("./logger");
const { startReminderScheduler } = require("./services/reminderService");

const PORT = process.env.PORT || 5000;
const server = app.listen(PORT, () => {
  logger.info(`Server running on port ${server.address().port}`);
  startReminderScheduler();
});

// The desktop shell reads server.address().port, since it binds an ephemeral port.
module.exports = server;
