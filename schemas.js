const BaseJoi = require('joi');
const { FACILITIES, PITCHES, ADDED_BY } = require('./utils/campOptions');

const extension = (joi) => ({
  type: 'string',
  base: joi.string(),
  messages: {
    'string.escapeHTML': '{{#label}} must not include < or >',
  },
  rules: {
    // Rejects < and >, the only characters that can start or end an HTML tag.
    // Apostrophes, quotes and & are fine: EJS's <%= %> escapes them on output.
    escapeHTML: {
      validate(value, helpers) {
        if (/[<>]/.test(value)) return helpers.error('string.escapeHTML', { value });
        return value;
      },
    },
  },
});

const Joi = BaseJoi.extend(extension);

// A single ticked checkbox arrives as a string, several as an array
const options = (keys) => Joi.array().single().items(Joi.string().valid(...keys));
const month = Joi.number().integer().min(1).max(12).empty('');

module.exports.campgroundSchema = Joi.object({
  campground: Joi.object({
    title: Joi.string().trim().required().escapeHTML(),
    price: Joi.number().required().min(0),
    location: Joi.string().trim().required().escapeHTML(),
    description: Joi.string().trim().required().escapeHTML(),
    facilities: options(FACILITIES),
    pitches: options(PITCHES),
    seasonFrom: month,
    seasonTo: month,
    addedBy: Joi.string().valid(...ADDED_BY),
    website: Joi.string().trim().uri({ scheme: ['http', 'https'] }).empty('').escapeHTML(),
  })
    .and('seasonFrom', 'seasonTo')
    .required(),
  deleteImages: Joi.array(),
});

module.exports.reviewSchema = Joi.object({
  review: Joi.object({
    rating: Joi.number().required().min(1).max(5),
    body: Joi.string().trim().required().escapeHTML(),
  }).required(),
});
