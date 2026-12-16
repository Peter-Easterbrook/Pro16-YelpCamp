const BaseJoi = require('joi');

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

module.exports.campgroundSchema = Joi.object({
  campground: Joi.object({
    title: Joi.string().required().escapeHTML(),
    price: Joi.number().required().min(0),
    location: Joi.string().required().escapeHTML(),
    description: Joi.string().required().escapeHTML(),
  }).required(),
  deleteImages: Joi.array(),
});

module.exports.reviewSchema = Joi.object({
  review: Joi.object({
    rating: Joi.number().required().min(1).max(5),
    body: Joi.string().required().escapeHTML(),
  }).required(),
});
