import aqua from '../images/aqua.png';
import clion from '../images/clion.png';
import datagrip from '../images/datagrip.png';
import goland from '../images/goland.png';
import intellijIdea from '../images/intellij-idea.png';
import phpstorm from '../images/phpstorm.png';
import pycharm from '../images/pycharm.png';
import rider from '../images/rider.png';
import rubymine from '../images/rubymine.png';
import webstorm from '../images/webstorm.png';

export const PRODUCT_IMAGES = {
  aqua,
  clion,
  datagrip,
  goland,
  intellij: intellijIdea,
  phpstorm,
  pycharm,
  rider,
  rubymine,
  webstorm,
} as const;

export type ProductImageId = keyof typeof PRODUCT_IMAGES;
