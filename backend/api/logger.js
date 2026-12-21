const path = require('path');
const winston = require('winston');
const j79 = require('j79-utils');
const fse = require('fs-extra');
const nexlEngine = require('nexl-engine');

const security = require('./security');
const confMgmt = require('./conf-mgmt');
const confConsts = require('../common/conf-constants');

const logFormat = winston.format.combine(
	winston.format.splat(),
	winston.format.printf(logFormatter)
);

const generalLog = winston.createLogger({
	level: 'info',
	format: logFormat,
	transports: [new winston.transports.Console()]
});

let fileTransport = null;

function logFormatter(info) {
	return j79.rawNowISODate() + ' [' + info.level.toUpperCase() + '] ' + (info.message ? info.message : '');
}

function configureLoggers() {
	// resolving settings
	const settings = confMgmt.getNexlSettingsCached();
	// log file location
	const logFileLocation = settings[confConsts.SETTINGS.LOG_FILE_LOCATION];

	// creating dirs structure if needed
	return fse.mkdirs(logFileLocation).then(_ => initInner(settings, logFileLocation))
}

function initInner(settings, logFileLocation) {
	// removing file transport
	if (fileTransport) {
		generalLog.remove(fileTransport);
		fileTransport.close();
	}
	// adding file transport for general
	fileTransport = new winston.transports.File({
		filename: path.join(logFileLocation, 'nexl.log'),
		tailable: settings[confConsts.SETTINGS.LOG_ROTATE_FILE_SIZE] > 0,
		maxsize: settings[confConsts.SETTINGS.LOG_ROTATE_FILE_SIZE] * 1024,
		maxFiles: settings[confConsts.SETTINGS.LOG_ROTATE_FILES_COUNT]
	});
	generalLog.add(fileTransport);

	// setting up level
	generalLog.level = settings[confConsts.SETTINGS.LOG_LEVEL];

	// setting up logger for nexl engine
	nexlEngine.setLogger(generalLog);

	generalLog.debug('Log is set up');
	return Promise.resolve();
}

function isLogLevel(level) {
	return generalLog.levels[generalLog.level] >= generalLog.levels[level];
}

function getAvailLevels() {
	return Object.keys(winston.config.npm.levels);
}

generalLog.importantMessage = function () {
	const args = Array.prototype.slice.call(arguments);
	generalLog.log(args[0], '');
	generalLog.log(args[0], '----------------------------------------------');
	args[1] = '| ' + args[1];
	generalLog.log.apply(generalLog, args);
	generalLog.log(args[0], '----------------------------------------------');
	generalLog.log(args[0], '');
};

function loggerInterceptor(req, res, next) {
	generalLog.debug("[method=%s], [url=%s], [clientHost=%s], [username=%s]", req.method.toUpperCase(), req.url, req.connection.remoteAddress, security.getLoggedInUsername(req));
	next();
}


// --------------------------------------------------------------------------------
module.exports.configureLoggers = configureLoggers;
module.exports.log = generalLog;
module.exports.LEVELS = Object.keys(winston.config.npm.levels);
module.exports.isLogLevel = isLogLevel;
module.exports.getAvailLevels = getAvailLevels;
module.exports.loggerInterceptor = loggerInterceptor;
// --------------------------------------------------------------------------------