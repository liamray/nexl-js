const winston = require('winston');

var logger = winston.createLogger({
	level: 'info',
	format: winston.format.combine(
		winston.format.splat(),
		winston.format.printf(info => '[' + info.level.toUpperCase() + '] ' + info.message)
	),
	transports: [new winston.transports.Console()]
});

module.exports.setLogger = function (aLoger) {
	logger = aLoger;
};

module.exports.logger = function () {
	return logger;
};

module.isLogLevel = function (level) {
	return logger.levels[logger.level] >= logger.levels[level];
};
