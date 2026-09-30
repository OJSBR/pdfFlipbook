<?php

/**
 * @file plugins/generic/pdfFlipbook/PdfFlipbookPlugin.php
 *
 * Copyright (c) 2026 OJSBR (https://ojsbr.com)
 * Distributed under the GNU GPL v3. For full terms see the file docs/COPYING.
 *
 * @class PdfFlipbookPlugin
 *
 * @brief Page-turning (flipbook) reading of PDF files, with StPageFlip and PDF.js.
 *
 * It lives next to the core PDF viewer instead of replacing it: the same reader
 * address answers in both modes, and the reader=flipbook query parameter decides.
 * Without it this plugin does nothing and the pdfJsViewer works as usual, which
 * is why the hook is added with the normal sequence, before pdfJsViewer
 * (SEQUENCE_LATE), and only aborts when the plugin really takes over.
 *
 * The flipbook draws pages on canvas: no text selection, search or screen reader
 * access. It is an alternative, never the default.
 */

namespace APP\plugins\generic\pdfFlipbook;

use APP\core\Application;
use APP\template\TemplateManager;
use PKP\core\JSONMessage;
use PKP\linkAction\LinkAction;
use PKP\linkAction\request\AjaxModal;
use PKP\plugins\GenericPlugin;
use PKP\plugins\Hook;

class PdfFlipbookPlugin extends GenericPlugin
{
    /** Query parameter and value that ask for the flipbook. */
    public const PARAM = 'reader';
    public const MODE = 'flipbook';

    /** The parameter of releases before 0.4.0.0, still honoured so shared links keep working. */
    public const LEGACY_PARAM = 'leitor';
    public const LEGACY_MODE = 'folhear';

    /** Template of the public book page, which also shows chapter pages. */
    private const BOOK_TEMPLATE = 'frontend/pages/book.tpl';

    /**
     * The settings of a press and their defaults. Out of the box the button sits
     * next to the PDF link and the reader chooses.
     *
     * - replacePdfLink: the button takes the place of the PDF link, which is hidden
     * - keepPdfLabel: when it does, the button keeps the label of the PDF link
     */
    public const DEFAULTS = [
        'replacePdfLink' => false,
        'keepPdfLabel' => false,
    ];

    /**
     * Register the plugin and, where it is enabled, its hooks.
     *
     * @param string $category
     * @param string $path
     * @param null|int $mainContextId
     */
    public function register($category, $path, $mainContextId = null): bool
    {
        $success = parent::register($category, $path, $mainContextId);
        // Only reader-facing requests of a press reach these hooks.
        if (!$success || Application::isUnderMaintenance() || !$this->getEnabled($mainContextId)) {
            return $success;
        }

        // Normal sequence: runs before pdfJsViewer, which uses SEQUENCE_LATE.
        Hook::add('CatalogBookHandler::view', $this->viewCallback(...));
        Hook::add('TemplateManager::display', $this->addButtonAssets(...));
        // OMP has two reading pages and each calls its own hook: the book page calls
        // Templates::Catalog::Book::*, the chapter page (when chapter pages are on)
        // calls Templates::Catalog::Chapter::*. They never run in the same request.
        Hook::add('Templates::Catalog::Book::Details', $this->addButtonData(...));
        Hook::add('Templates::Catalog::Chapter::Details', $this->addButtonData(...));

        return $success;
    }

    /**
     * Name shown in the plugins list.
     */
    public function getDisplayName(): string
    {
        return __('plugins.generic.pdfFlipbook.displayName');
    }

    /**
     * Description shown in the plugins list.
     */
    public function getDescription(): string
    {
        return __('plugins.generic.pdfFlipbook.description');
    }

    /**
     * The settings of a press, with the defaults filled in.
     *
     * @return array{replacePdfLink: bool, keepPdfLabel: bool}
     */
    public function settings(int $contextId): array
    {
        $settings = [];
        foreach (self::DEFAULTS as $name => $default) {
            $value = $this->getSetting($contextId, $name);
            $settings[$name] = $value === null ? $default : (bool) $value;
        }

        return $settings;
    }

    /**
     * The settings link in the plugins list.
     *
     * @param \PKP\core\PKPRequest $request
     * @param array $actionArgs
     */
    public function getActions($request, $actionArgs): array
    {
        // The settings belong to a press; there is nothing to set up for the site.
        if (!$request->getContext() || !$this->getEnabled()) {
            return parent::getActions($request, $actionArgs);
        }
        $router = $request->getRouter();

        return array_merge(
            [
                new LinkAction(
                    'settings',
                    new AjaxModal(
                        $router->url($request, null, null, 'manage', null, array_merge($actionArgs, ['verb' => 'settings'])),
                        $this->getDisplayName()
                    ),
                    __('manager.plugins.settings'),
                    null
                ),
            ],
            parent::getActions($request, $actionArgs)
        );
    }

    /**
     * The settings form.
     *
     * @param array $args
     * @param \PKP\core\PKPRequest $request
     */
    public function manage($args, $request): JSONMessage
    {
        $context = $request->getContext();
        if ($request->getUserVar('verb') !== 'settings' || !$context) {
            return parent::manage($args, $request);
        }

        $form = new PdfFlipbookSettingsForm($this, (int) $context->getId());
        if ($request->getUserVar('save')) {
            $form->readInputData();
            if ($form->validate()) {
                $form->execute();
                return new JSONMessage(true);
            }
        } else {
            $form->initData();
        }

        return new JSONMessage(true, $form->fetch($request));
    }

    /**
     * Whether the flipbook takes over a file: a PDF, when the flipbook was asked for.
     *
     * @param null|string $requestedMode The mode asked for in the request (see requestedMode())
     * @param null|string $mimetype The mimetype of the submission file
     */
    public static function takesOver(?string $requestedMode, ?string $mimetype): bool
    {
        return $requestedMode === self::MODE && $mimetype === 'application/pdf';
    }

    /**
     * The mode asked for, from the current parameter or the one of earlier releases.
     *
     * @param null|string $value The value of the reader parameter
     * @param null|string $legacyValue The value of the parameter of earlier releases
     */
    public static function requestedMode(?string $value, ?string $legacyValue): ?string
    {
        if ($value !== null && $value !== '') {
            return $value;
        }

        return $legacyValue === self::LEGACY_MODE ? self::MODE : null;
    }

    /**
     * Show the flipbook reader when it was asked for.
     *
     * @param string $hookName
     * @param array $args [$handler, $submission, $publicationFormat, $submissionFile]
     */
    public function viewCallback($hookName, $args): bool
    {
        [, $submission, $publicationFormat, $submissionFile] = array_pad($args, 4, null);
        if (!$submission || !$publicationFormat || !$submissionFile) {
            return Hook::CONTINUE;
        }

        $request = Application::get()->getRequest();
        $mode = self::requestedMode($request->getUserVar(self::PARAM), $request->getUserVar(self::LEGACY_PARAM));
        if (!self::takesOver($mode, $submissionFile->getData('mimetype'))) {
            // Left to pdfJsViewer.
            return Hook::CONTINUE;
        }

        $publication = null;
        foreach ($submission->getData('publications') as $candidate) {
            if ($candidate->getId() === $publicationFormat->getData('publicationId')) {
                $publication = $candidate;
                break;
            }
        }

        $filePath = [$submission->getBestId(), $publicationFormat->getId(), $submissionFile->getId()];
        $templateMgr = TemplateManager::getManager($request);
        $templateMgr->assign([
            'pluginUrl' => $request->getBaseUrl() . '/' . $this->getPluginPath(),
            'assetVersion' => $this->assetVersion(),
            'publication' => $publication,
            'submissionFile' => $submissionFile,
            'publicationFormat' => $publicationFormat,
            'publishedSubmission' => $submission,
            'pdfUrl' => $request->url(null, 'catalog', 'download', $filePath),
            'parentUrl' => $request->url(null, 'catalog', 'book', [$submission->getBestId()]),
            'pdfViewerUrl' => $request->url(null, 'catalog', 'view', $filePath),
            'pageLimit' => 1000,
        ]);
        $templateMgr->display($this->getTemplateResource('flipbook.tpl'));

        // Taken over: pdfJsViewer does not run.
        return Hook::ABORT;
    }

    /**
     * The version in the address of the plugin's own files. PKP appends
     * ?v={application version} to URLs without a query, which does not change
     * when only the plugin is updated: browsers kept the script of the previous
     * release, and a new setting reached the page but not the script that reads it.
     */
    public function assetVersion(): string
    {
        $version = $this->getCurrentVersion();

        return $version ? $version->getVersionString() : '0';
    }

    /**
     * Add the script and the stylesheet of the flipbook button to the book page.
     *
     * @param string $hookName
     * @param array $args [$templateMgr, $template, $sendContentType, $charset, $output]
     */
    public function addButtonAssets($hookName, $args): bool
    {
        if (($args[1] ?? null) !== self::BOOK_TEMPLATE) {
            return Hook::CONTINUE;
        }

        $request = Application::get()->getRequest();
        $templateMgr = TemplateManager::getManager($request);
        $base = $request->getBaseUrl() . '/' . $this->getPluginPath();
        $stamp = '?v=' . urlencode($this->assetVersion());
        $templateMgr->addJavaScript('pdfFlipbookButton', $base . '/js/button.js' . $stamp, ['contexts' => ['frontend']]);
        $templateMgr->addStyleSheet('pdfFlipbookButton', $base . '/styles/button.css' . $stamp, ['contexts' => ['frontend']]);

        return Hook::CONTINUE;
    }

    /**
     * Add the labels, the query parameter and the settings the button script needs
     * to the page. The button is added by the script because OMP has no hook inside
     * the download link template.
     *
     * @param string $hookName
     * @param array $args [$params, $smarty, &$output]
     */
    public function addButtonData($hookName, $args): bool
    {
        $context = Application::get()->getRequest()->getContext();
        $output = &$args[2];
        $output .= self::buttonData($context ? $this->settings((int) $context->getId()) : self::DEFAULTS);

        return Hook::CONTINUE;
    }

    /**
     * The element that hands the labels and the settings to the button script.
     *
     * @param array{replacePdfLink: bool, keepPdfLabel: bool} $settings
     */
    public static function buttonData(array $settings): string
    {
        $attributes = [
            'data-param' => self::PARAM . '=' . self::MODE,
            'data-label' => __('plugins.generic.pdfFlipbook.flipThrough'),
            'data-title' => __('plugins.generic.pdfFlipbook.flipThroughTitle'),
        ];
        // Present only when on: the script reads them with hasAttribute().
        if ($settings['replacePdfLink']) {
            $attributes['data-replace'] = '1';
            if ($settings['keepPdfLabel']) {
                $attributes['data-keep-label'] = '1';
            }
        }

        $html = '<div class="pdfFlipbookButtonData" hidden';
        foreach ($attributes as $name => $value) {
            $html .= ' ' . $name . '="' . htmlspecialchars($value, ENT_QUOTES, 'UTF-8') . '"';
        }

        return $html . '></div>';
    }
}
