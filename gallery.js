(() => {
  'use strict';

  const galleries = {
    portrait: {
      name: '虞博锐',
      images: [
        { title: '个人肖像', file: 'portrait.webp', description: '彩色原照。' }
      ]
    },
    navigation: {
      name: '动态环境中的无人机导航',
      images: [
        { title: '仿真轨迹', file: 'trajectory.webp', description: '同一动态场景中五种方案的代表性轨迹。每个子图记录一次仿真。' },
        { title: '录用函节选', file: 'acceptance.png', description: 'ICUSAC 2026 录用函节选。作者为 Borui Yu，论文题目为 Predictive and Risk-Aware UAV Navigation with Conformalized Clearance in Dynamic 3D Environments。' }
      ]
    },
    robot: {
      name: '智能物流搬运机器人',
      images: [
        { title: '整车装配', file: 'robot-assembly.webp', description: '四轮移动底盘、竖向立柱和前伸吊机臂的 SolidWorks 总装视图。' },
        { title: '三指夹爪', file: 'robot-gripper.webp', description: '从末端方向观察三根夹指与上部安装结构。' },
        { title: '横移滑台', file: 'robot-slide.webp', description: '滑台、导向杆与夹爪连接位置的侧向装配视图。' }
      ]
    }
  };

  const dialog = document.getElementById('viewer');
  if (!dialog || typeof dialog.showModal !== 'function') return;
  const context = dialog.querySelector('#viewer-context');
  const title = dialog.querySelector('#viewer-title');
  const image = dialog.querySelector('#viewer-image');
  const description = dialog.querySelector('#viewer-description');
  const tabs = dialog.querySelector('#viewer-tabs');
  const original = dialog.querySelector('#viewer-original');
  let group;
  let index;
  let trigger;

  function showImage(next) {
    index = next;
    const entry = group.images[index];
    context.textContent = group.name;
    title.textContent = entry.title;
    image.alt = entry.description;
    image.src = 'assets/' + entry.file;
    description.textContent = entry.description;
    original.href = image.src;
    Array.from(tabs.children).forEach((button, number) => {
      button.setAttribute('aria-pressed', String(number === index));
    });
  }

  document.addEventListener('click', event => {
    const link = event.target.closest('a[data-view]');
    if (!link || event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    const nextGroup = galleries[link.dataset.view];
    if (!nextGroup) return;
    event.preventDefault();
    group = nextGroup;
    trigger = link;
    tabs.replaceChildren();
    if (group.images.length > 1) {
      group.images.forEach((entry, number) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = entry.title;
        button.addEventListener('click', () => showImage(number));
        tabs.append(button);
      });
    }
    showImage(Number(link.dataset.index || 0));
    dialog.showModal();
  });

  dialog.querySelector('.close-view').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => trigger?.focus({ preventScroll: true }));
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const bounds = dialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
  });
  dialog.addEventListener('keydown', event => {
    if (group.images.length < 2 || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    const step = event.key === 'ArrowRight' ? 1 : -1;
    showImage((index + step + group.images.length) % group.images.length);
    if (tabs.contains(document.activeElement)) tabs.children[index].focus();
  });
})();
