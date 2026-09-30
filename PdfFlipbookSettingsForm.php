<?php

/**
 * @file plugins/generic/pdfFlipbook/PdfFlipbookSettingsForm.php
 *
 * Copyright (c) 2026 OJSBR (https://ojsbr.com)
 * Distributed under the GNU GPL v3. For full terms see the file docs/COPYING.
 *
 * @class PdfFlipbookSettingsForm
 *
 * @brief How the flipbook button stands next to the PDF link, per press.
 */

namespace APP\plugins\generic\pdfFlipbook;

use APP\template\TemplateManager;
use PKP\form\Form;
use PKP\form\validation\FormValidatorCSRF;
use PKP\form\validation\FormValidatorPost;

class PdfFlipbookSettingsForm extends Form
{
    public function __construct(private PdfFlipbookPlugin $plugin, private int $contextId)
    {
        parent::__construct($plugin->getTemplateResource('settingsForm.tpl'));

        $this->addCheck(new FormValidatorPost($this));
        $this->addCheck(new FormValidatorCSRF($this));
    }

    public function initData(): void
    {
        $this->_data = $this->plugin->settings($this->contextId);
    }

    public function readInputData(): void
    {
        $this->readUserVars(array_keys(PdfFlipbookPlugin::DEFAULTS));
    }

    public function fetch($request, $template = null, $display = false)
    {
        TemplateManager::getManager($request)->assign('pluginName', $this->plugin->getName());

        return parent::fetch($request, $template, $display);
    }

    public function execute(...$functionArgs)
    {
        // An unticked box is not posted at all: no value means off.
        foreach (array_keys(PdfFlipbookPlugin::DEFAULTS) as $name) {
            $this->plugin->updateSetting($this->contextId, $name, (bool) $this->getData($name), 'bool');
        }

        return parent::execute(...$functionArgs);
    }
}
