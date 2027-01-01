'use strict';
const { workerData } = require('worker_threads');
require('./shield').compile(workerData.texts, workerData.out);
